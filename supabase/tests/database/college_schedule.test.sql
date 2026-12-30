-- Who sets the college's period times, working days, time zone and holidays, and what
-- they may not take away (20261231010000_college_schedule.sql).
-- Run against the local stack only: `supabase test db --local` (never --linked).
-- Everything runs in one transaction and is rolled back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;
SELECT plan(52);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

\ir ../fixtures/college.psql
\ir ../fixtures/timetable.psql

CREATE FUNCTION pg_temp.read(p_who text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_college_schedule(pg_temp.id(p_who), pg_temp.id('college'));
$$;
CREATE FUNCTION pg_temp.opens(p_who text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN CASE WHEN (pg_temp.read(p_who) ->> 'can_change')::boolean THEN 'changes' ELSE 'reads' END;
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;

-- The functions are the only way in
SELECT is((SELECT string_agg(role || ': ' || p.proname, ', ' ORDER BY role, p.proname)
           FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           CROSS JOIN unnest(ARRAY['anon', 'authenticated', 'service_role']) role
           WHERE n.nspname = 'public' AND p.proname ~ 'timetable|college_' AND has_function_privilege(role, p.oid, 'EXECUTE')),
          'service_role: add_college_holiday, service_role: publish_class_timetable, service_role: read_class_timetable, '
          'service_role: read_class_timetables, service_role: read_college_schedule, service_role: read_my_teaching_timetable, '
          'service_role: read_my_timetable, service_role: remove_class_timetable, service_role: remove_college_holiday, '
          'service_role: save_class_timetable, service_role: save_college_schedule',
          'only the backend can call the five reads and six commands, and nothing else');
SELECT is_empty(
    $$SELECT role, t FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) role
      CROSS JOIN unnest(ARRAY['college_schedules', 'college_periods', 'college_holidays', 'class_timetables', 'class_timetable_entries']) t
      WHERE has_table_privilege(role, 'public.' || t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')$$,
    'no API role can touch the timetable tables');
SELECT is((SELECT count(*) FROM pg_class WHERE relrowsecurity AND relnamespace = 'public'::regnamespace
           AND relname IN ('college_schedules', 'college_periods', 'college_holidays', 'class_timetables', 'class_timetable_entries')),
          5::bigint, 'and row level security is on for each');
SELECT is(pg_temp.opens(who), outcome, who || ': ' || outcome) FROM (VALUES
    ('admin', 'changes'), ('hodcse', 'reads'), ('hodmaths', 'reads'), ('teacher', '42501'), ('incharge', '42501'),
    ('suspended', '42501'), ('foreign', '42501'), ('asha', '42501')) v(who, outcome);

-- Before anything is set
SELECT is(pg_temp.read('admin') @> '{"schedule_version": 0, "time_zone": "Asia/Kolkata", "periods": [], "working_days": [], "holidays": []}',
          true, 'a college starts without periods, in the time zone of India');

-- Setting the day
SELECT is(pg_temp.day(who, version, periods, zone), outcome, why) FROM (VALUES
    ('hodcse', 0, 'P1 09:00 10:00', 'UTC', 'P1801', 'a head does not set the times'),
    ('teacher', 0, 'P1 09:00 10:00', 'UTC', '42501', 'nor does a teacher'),
    ('admin', 0, 'P1 09:00 10:00', 'India', 'P1802', 'a time zone must be a real one'),
    ('admin', 0, 'P1 09:00 10:00, P2 09:30 10:30', 'UTC', 'P1802', 'periods do not overlap'),
    ('admin', 0, 'Tea 09:00 10:00 break', 'UTC', 'P1802', 'one period must be for classes'),
    ('admin', 0, 'P1 10:00 09:00', 'UTC', '23514', 'a period ends after it starts'),
    ('admin', 1, 'P1 09:00 10:00', 'UTC', 'P1805', 'an unknown version is refused'),
    ('admin', 0, 'P2 10:00 11:00, P1 09:00 10:00, Tea 11:00 11:15 break, P3 11:15 12:15', 'UTC', 'version 1', 'an administrator sets the day'),
    ('admin', 0, 'P1 09:00 10:00', 'UTC', 'P1805', 'and does not save over a change they have not seen')) v(who, version, periods, zone, outcome, why);
SELECT is((SELECT string_agg(concat_ws(' ', p ->> 'name', p ->> 'starts_at', p ->> 'ends_at', p ->> 'is_break'), ', ' ORDER BY n)
           FROM jsonb_array_elements(pg_temp.read('hodcse') -> 'periods') WITH ORDINALITY x(p, n)),
          'P1 09:00 10:00 false, P2 10:00 11:00 false, Tea 11:00 11:15 true, P3 11:15 12:15 false', 'periods are read in the order of the day');
SELECT is(jsonb_array_length(pg_temp.read('admin') -> 'working_days'), 6, 'with the working days');

-- The college's own date
UPDATE college_schedules SET time_zone = 'Pacific/Kiritimati';
SELECT is(college_today(pg_temp.id('college')), (now() AT TIME ZONE 'UTC' + interval '14 hours')::date, 'today is the day it is in the college');
UPDATE college_schedules SET time_zone = 'Pacific/Pago_Pago';
SELECT is(college_today(pg_temp.id('college')), (now() AT TIME ZONE 'UTC' - interval '11 hours')::date, 'wherever it is');
SELECT is(college_today(pg_temp.id('other')), (now() AT TIME ZONE 'UTC' + interval '330 minutes')::date, 'another college has its own');
UPDATE college_schedules SET time_zone = 'UTC';

-- Changing it while timetables use it
SELECT is(pg_temp.save('hodcse', 'sec_a', 0, 0, 'a_prog 1 P2 Lab-1'), 'version 1', 'a timetable uses the second period of tomorrow');
CREATE TEMP TABLE second_period ON COMMIT DROP AS SELECT pg_temp.period('P2') AS period_id;
SELECT is(pg_temp.read('admin') @> jsonb_build_object('used_weekdays', jsonb_build_array(pg_temp.wd(1)),
              'used_period_ids', (SELECT jsonb_build_array(period_id) FROM second_period)), true, 'what is used is named');
SELECT is(pg_temp.day('admin', 1, periods, 'UTC', off), outcome, why) FROM (VALUES
    ('P1 09:00 10:00', 3, 'P1803', 'a used period is not taken away'),
    ('P1 09:00 10:00, P2 10:00 11:00 break', 3, 'P1803', 'nor made a break'),
    ('P1 09:00 10:00, P2 10:00 11:00', 1, 'P1803', 'nor is a used day'),
    ('P1 08:30 09:30, P2 09:30 10:30', 3, 'version 2', 'its times change, and unused periods go')) v(periods, off, outcome, why);
SELECT is((SELECT period_id FROM second_period), pg_temp.period('P2'), 'a period keeps its place in the timetable');
SELECT is((SELECT count(*) FROM college_periods WHERE place IS NULL), 2::bigint, 'the ones taken away are kept for older timetables');
SELECT is(pg_temp.remove('hodcse', 'sec_a', 1, 'draft'), 'version 2', 'once the draft is discarded');
SELECT is(pg_temp.day('admin', 2, 'P1 09:00 10:00'), 'version 3', 'the period can go');

-- Holidays
SELECT is(pg_temp.holiday(who, name, starts, ends), outcome, why) FROM (VALUES
    ('admin', ' Founders Day ', 5, 5, 'added', 'an administrator adds a holiday'),
    ('admin', 'Founders Day', 5, 5, '23505', 'once'),
    ('admin', 'Break', 8, 7, '23514', 'it ends on or after its first day'),
    ('admin', 'Break', 8, 129, '23514', 'and within 120 days'),
    ('admin', ' ', 8, 9, '23514', 'and has a name'),
    ('hodcse', 'Other', 8, 9, 'P1801', 'a head adds none')) v(who, name, starts, ends, outcome, why);
SELECT is(pg_temp.read('hodcse') -> 'holidays' @> '[{"name": "Founders Day"}]', true, 'a head reads them');
CREATE TEMP TABLE founders ON COMMIT DROP AS SELECT holiday_id FROM college_holidays;
SELECT throws_ok($$SELECT remove_college_holiday(pg_temp.id('hodcse'), pg_temp.id('college'), holiday_id) FROM founders$$, 'P1801', NULL, 'a head removes none');
SELECT lives_ok($$SELECT remove_college_holiday(pg_temp.id('admin'), pg_temp.id('college'), holiday_id) FROM founders$$, 'an administrator removes one');
SELECT throws_ok($$SELECT remove_college_holiday(pg_temp.id('admin'), pg_temp.id('college'), holiday_id) FROM founders$$, 'P0002', NULL, 'and it is gone');

-- A limited administrator needs Academic Setup
SELECT is((SELECT count(*) FROM role_permissions rp JOIN roles r ON r.id = rp.role_id JOIN permissions p ON p.permission_id = rp.permission_id
           WHERE r.name = 'admin' AND p.code = 'courses.manage' AND p.is_active), 1::bigint, 'every administrator holds the permission it is checked by');
INSERT INTO institution_admin_access (institution_id, user_id, areas, allowed_codes, updated_by)
VALUES (pg_temp.id('college'), pg_temp.id('admin'), ARRAY['staff_faculty'], institution_admin_area_codes(ARRAY['staff_faculty']), pg_temp.id('admin'));
SELECT is(pg_temp.opens('admin'), '42501', 'an administrator without Academic Setup does not reach it');
UPDATE institution_admin_access SET areas = ARRAY['academic_setup'], allowed_codes = institution_admin_area_codes(ARRAY['academic_setup']);
SELECT is(pg_temp.opens('admin'), 'changes', 'and with it does');
DELETE FROM institution_admin_access;

SELECT is((SELECT string_agg(action || ' ' || n, ', ' ORDER BY action) FROM (
              SELECT action, count(*) AS n FROM admin_audit_log WHERE action LIKE 'college.%' GROUP BY 1) q),
          'college.holiday.add 1, college.holiday.remove 1, college.schedule.update 3', 'every change is logged, and nothing that was refused');
SELECT is((SELECT record_data #>> '{before,periods,0,starts_at}' || ' ' || (record_data #>> '{after,periods,0,starts_at}')
           FROM admin_audit_log WHERE action = 'college.schedule.update' AND record_data #>> '{after,schedule_version}' = '2'),
          '09:00 08:30', 'with the times before and after');
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);
SELECT is(pg_temp.opens('admin') || ' ' || pg_temp.day('admin', 3, 'P1 09:00 10:00'), '42501 42501', 'only the backend may ask');
SELECT * FROM finish();
ROLLBACK;
