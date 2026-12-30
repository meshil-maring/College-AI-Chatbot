-- What a teacher and a student see of the published timetables, day by day
-- (20261231030000_class_timetable_weeks.sql).
-- Run against the local stack only: `supabase test db --local` (never --linked).
-- Everything runs in one transaction and is rolled back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;
SELECT plan(47);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

\ir ../fixtures/college.psql
\ir ../fixtures/timetable.psql

SELECT pg_temp.day('admin', 0, 'P1 09:00 10:00, P2 10:00 11:00, Tea 11:00 11:15 break, P3 11:15 12:15, P4 12:15 13:15');
SELECT is(pg_temp.on_day('asha', 7), 'nothing', 'nothing is shown before a timetable');
SELECT is(pg_temp.week('asha', 0) @> '{"has_timetable": false, "next_starts_on": null, "needs_registration": false}', true, 'and that is said');

-- Section A from tomorrow, and a change from the fourteenth day on
SELECT is(pg_temp.save('hodcse', 'sec_a', 0, 1, 'a_prog 1 P1 Lab-1, a_prog 1 P2 Lab-1, a_prog 1 P3 Lab-1, a_calc 1 P4, a_elec 2 P1, a_calc 2 P2 - group, a_prog 2 P2 - group'), 'version 1', 'a week is drafted');
SELECT is(pg_temp.on_day('asha', 8) || ', ' || (pg_temp.week('asha', 8) ->> 'has_timetable'), 'nothing, false', 'a draft is not shown');
SELECT is(pg_temp.publish('hodcse', 'sec_a', 1), 'version 2', 'and published');
SELECT is(pg_temp.save('hodcse', 'sec_a', 2, 14, 'a_prog 1 P4 Room-9'), 'version 3', 'a later week is drafted');
SELECT is(pg_temp.publish('hodcse', 'sec_a', 3), 'version 4', 'and published');

SELECT is(pg_temp.on_day(who, day), seen, why) FROM (VALUES
    ('asha', 0, 'nothing', 'nothing before it starts'),
    ('asha', 1, 'PROG 09:00-11:00 Lab-1; PROG 11:15-12:15 Lab-1; CALC 12:15-13:15', 'periods in a row are one class, and a break ends it'),
    ('asha', 8, 'PROG 09:00-11:00 Lab-1; PROG 11:15-12:15 Lab-1; CALC 12:15-13:15', 'it repeats every week'),
    ('asha', 2, 'ELEC 09:00-10:00; CALC 10:00-11:00; PROG 10:00-11:00', 'a student sees the optional subject they chose'),
    ('bala', 2, 'CALC 10:00-11:00; PROG 10:00-11:00', 'and not one they did not'),
    ('farid', 1, 'nothing', 'nor those of another section'),
    ('chitra', 1, 'nothing', 'someone who has not registered has no classes'),
    ('asha', 15, 'PROG 12:15-13:15 Room-9', 'a later timetable takes over on its day'),
    ('asha', 85, 'PROG 12:15-13:15 Room-9', 'and lasts'),
    ('asha', 92, 'nothing', 'until the term ends'),
    ('teacher', 1, 'PROG 09:00-11:00 Lab-1; PROG 11:15-12:15 Lab-1', 'a teacher sees only what they teach'),
    ('later', 1, 'nothing', 'someone who starts later sees nothing yet'),
    ('later', 8, 'PROG 09:00-11:00 Lab-1; PROG 11:15-12:15 Lab-1', 'and their classes from then on'),
    ('expired', 1, 'nothing', 'someone whose teaching has ended sees none'),
    ('former', 1, 'nothing', 'nor someone who was taken off'),
    ('incharge', 1, 'nothing', 'a Class In-Charge has no classes by that alone')) v(who, day, seen, why);
SELECT is(pg_temp.week('chitra', 1) ->> 'needs_registration', 'true', 'and is told to register');
SELECT is(pg_temp.week('asha', -7) @> jsonb_build_object('has_timetable', false, 'next_starts_on', current_date + 1), true, 'an earlier week names the day classes begin');

SELECT is((SELECT array_agg((d ->> 'weekday')::int) FROM jsonb_array_elements(pg_temp.week('teacher', 4) -> 'days') d), ARRAY[1, 2, 3, 4, 5, 6, 7], 'a week runs from Monday to Sunday');
SELECT is((SELECT array_agg((d ->> 'weekday')::int) FROM jsonb_array_elements(pg_temp.week('teacher', 4) -> 'days') d WHERE NOT (d ->> 'is_working_day')::boolean), ARRAY[pg_temp.wd(3)], 'and names the days without classes');
SELECT is((SELECT c FROM jsonb_array_elements(pg_temp.week('teacher', 8) -> 'days') d, jsonb_array_elements(d -> 'classes') c WHERE c ->> 'starts_at' = '09:00' LIMIT 1),
          jsonb_build_object('academic_offering_id', pg_temp.id('a_prog'), 'subject_code', 'PROG', 'subject_name', 'Programming', 'section_name', 'Section A',
              'batch_name', 'CSE batch', 'room', 'Lab-1', 'for_group', false, 'period_ids', jsonb_build_array(pg_temp.period('P1'), pg_temp.period('P2')),
              'period_names', '["P1", "P2"]'::jsonb, 'starts_at', '09:00', 'ends_at', '11:00', 'teacher_names', '["Later Test", "Teacher Test"]'::jsonb),
          'a class says what, where, when and by whom');
SELECT is((SELECT count(*) FROM jsonb_array_elements(pg_temp.week('asha', 2) -> 'days') d, jsonb_array_elements(d -> 'classes') c
           WHERE (d ->> 'day')::date = current_date + 2 AND (c ->> 'for_group')::boolean), 2::bigint, 'classes for a part of the section are marked');
SELECT is((SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(pg_temp.week('asha', 0)) k),
          ARRAY['days', 'has_timetable', 'institution_id', 'needs_registration', 'next_starts_on', 'periods', 'time_zone', 'today', 'working_days'], 'a student gets nothing about the making of timetables');

-- Holidays
SELECT is(pg_temp.holiday('admin', 'Founders Day', 8, 9), 'added', 'a holiday is added');
SELECT is(pg_temp.on_day('asha', 8) || ', ' || pg_temp.on_day('teacher', 8) || ', ' || pg_temp.on_day('asha', 1),
          'Founders Day, Founders Day, PROG 09:00-11:00 Lab-1; PROG 11:15-12:15 Lab-1; CALC 12:15-13:15', 'there are no classes on it, and only on it');

-- One class of two sections, whose IDs are in the other order
INSERT INTO teaching_assignments (institution_id, academic_offering_id, faculty_user_id, department_id, status, needs_approval, starts_on, requested_by)
VALUES (pg_temp.id('college'), pg_temp.id('b_prog'), pg_temp.id('teacher'), pg_temp.id('cse'), 'active', false, current_date - 10, pg_temp.id('admin'));
SELECT is(pg_temp.save('hodcse', 'sec_b', 0, 1, 'b_prog 1 P1 Lab-1, b_prog 1 P2 Lab-1') || ', ' || pg_temp.publish('hodcse', 'sec_b', 1), 'version 1, version 2', 'two sections share a class');
SELECT is((SELECT array_agg(c ->> 'section_name') FROM jsonb_array_elements(pg_temp.week('teacher', 1) -> 'days') d, jsonb_array_elements(d -> 'classes') c
           WHERE (d ->> 'day')::date = current_date + 1 AND c ->> 'starts_at' = '09:00'), ARRAY['Section A', 'Section B'], 'and their teacher reads them in order');
DELETE FROM teaching_assignments WHERE academic_offering_id = pg_temp.id('b_prog') AND faculty_user_id = pg_temp.id('teacher');

-- Taking a period away later leaves the weeks that used it as they were
UPDATE class_timetables SET starts_on = current_date - 14 WHERE starts_on = current_date + 1;
UPDATE class_timetables SET starts_on = current_date WHERE starts_on = current_date + 14;
SELECT is(pg_temp.day('admin', 1, 'P1 09:00 10:00, P2 10:00 11:00, Tea 11:00 11:15 break, P4 12:15 13:15'), 'version 2', 'the third period goes');
SELECT is(pg_temp.on_day('asha', -6), 'PROG 09:00-11:00 Lab-1; PROG 11:15-12:15 Lab-1; CALC 12:15-13:15', 'last week still shows it');

-- A subject taken out of the section, which needs that no student takes it
DELETE FROM student_offering_enrollments WHERE academic_offering_id = pg_temp.id('a_prog');
UPDATE academic_offerings SET is_active = false WHERE academic_offering_id = pg_temp.id('a_prog');
SELECT is(pg_temp.on_day('teacher', -6) || ', ' || pg_temp.on_day('asha', -6), 'nothing, CALC 12:15-13:15', 'is no longer shown');

-- Only their own
SELECT throws_ok(format('SELECT public.%s(pg_temp.id(%L), pg_temp.id(%L))', f, who, college), '42501', NULL, format('%s of %s is refused for %s', f, college, who))
FROM (VALUES ('read_my_timetable', 'teacher', 'college'), ('read_my_timetable', 'admin', 'college'), ('read_my_timetable', 'asha', 'other'), ('read_my_timetable', 'esha', 'college'),
             ('read_my_teaching_timetable', 'asha', 'college'), ('read_my_teaching_timetable', 'admin', 'college'), ('read_my_teaching_timetable', 'foreign', 'college'),
             ('read_my_teaching_timetable', 'suspended', 'college')) v(f, who, college);
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);
SELECT throws_ok(format('SELECT pg_temp.week(%L, 0)', who), '42501', NULL, 'only the backend may ask for ' || who) FROM unnest(ARRAY['teacher', 'asha']) who;
SELECT * FROM finish();
ROLLBACK;
