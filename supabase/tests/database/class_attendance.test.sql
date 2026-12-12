-- Who may mark a class, for which days, and how the marks are counted
-- (20261212030000_class_attendance.sql, 20261212040000_class_attendance_reads.sql and
-- 20261212050000_class_attendance_commands.sql).
-- Run against the local stack only: `supabase test db --local` (never --linked).
-- Everything runs in one transaction and is rolled back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;
SELECT plan(81);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

\ir ../fixtures/college.psql

-- The class is Programming in Section A. Asha joined it with the term, Bala three
-- days ago; Esha has left and Chitra has not registered.
UPDATE student_offering_enrollments SET enrolled_at = now() - CASE
    WHEN semester_registration_id = pg_temp.id('reg_bala') THEN interval '3 days' ELSE interval '25 days' END;

-- Marks by name, as in 'asha present, bala late'. A dash is no mark.
CREATE FUNCTION pg_temp.marks(p_marks text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT COALESCE(jsonb_object_agg(pg_temp.id('student_' || split_part(m, ' ', 1)), NULLIF(split_part(m, ' ', 2), '-')), '{}')
    FROM unnest(string_to_array(p_marks, ', ')) m;
$$;
-- A class by how many days ago it was held and its number on that day.
CREATE FUNCTION pg_temp.held(p_days int, p_number int) RETURNS uuid LANGUAGE sql AS $$
    SELECT h.session_id FROM public.class_attendance_held(pg_temp.id('college'), pg_temp.id('a_prog')) h
    WHERE h.held_on = current_date - p_days AND h.class_number = p_number;
$$;
-- The commands answer with the version they leave, or the code they are refused with.
CREATE FUNCTION pg_temp.mark(p_who text, p_days int, p_number int, p_marks text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN 'version ' || (public.mark_class_attendance(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'),
        current_date - p_days, p_number, pg_temp.marks(p_marks)) ->> 'version');
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;
CREATE FUNCTION pg_temp.correct(p_who text, p_days int, p_number int, p_version int, p_marks text)
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN 'version ' || (public.correct_class_attendance(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'),
        pg_temp.held(p_days, p_number), p_version, pg_temp.marks(p_marks)) ->> 'version');
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;
CREATE FUNCTION pg_temp.remove(p_who text, p_days int, p_number int, p_version int) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN 'version ' || (public.remove_class_attendance(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'),
        pg_temp.held(p_days, p_number), p_version) ->> 'version');
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;
CREATE FUNCTION pg_temp.sheet(p_who text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_class_attendance(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'));
$$;
CREATE FUNCTION pg_temp.one(p_who text, p_session uuid) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_class_attendance_session(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'), p_session);
$$;
CREATE FUNCTION pg_temp.own(p_who text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_my_attendance(pg_temp.id(p_who), pg_temp.id('college')) -> 'subjects';
$$;
CREATE FUNCTION pg_temp.own_subject(p_who text, p_class text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_my_subject_attendance(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id(p_class));
$$;
-- The days someone may add a class for, counted from today.
CREATE FUNCTION pg_temp.days(p_who text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_sheet jsonb;
BEGIN
    v_sheet := pg_temp.sheet(p_who);
    RETURN COALESCE((v_sheet ->> 'editable_from')::date - current_date || ' to '
        || (v_sheet ->> 'editable_until')::date - current_date, 'only reads');
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;

-- The functions are the only way in
SELECT is((SELECT string_agg(role || ': ' || p.proname, ', ' ORDER BY role, p.proname)
           FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           CROSS JOIN unnest(ARRAY['anon', 'authenticated', 'service_role']) role
           WHERE n.nspname = 'public' AND p.proname ~ 'attendance' AND has_function_privilege(role, p.oid, 'EXECUTE')),
          'service_role: correct_class_attendance, service_role: mark_class_attendance, service_role: read_class_attendance, '
          'service_role: read_class_attendance_session, service_role: read_my_attendance, '
          'service_role: read_my_subject_attendance, service_role: remove_class_attendance',
          'only the backend can call the four reads and three commands, and nothing else');
SELECT is_empty(
    $$SELECT role, t FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) role
      CROSS JOIN unnest(ARRAY['class_attendance_sessions', 'class_attendance_marks', 'class_attendance_changes']) t
      WHERE has_table_privilege(role, 'public.' || t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')$$,
    'no API role can touch the attendance tables');

-- Who opens it, and the days they may add
SELECT is(pg_temp.days(who), days, who || ': ' || days) FROM (VALUES
    ('teacher', '-7 to 0'), ('incharge', 'only reads'), ('hodcse', '-30 to 0'), ('hodmaths', 'P0002'), ('former', 'P0002'),
    ('expired', 'P0002'), ('later', 'P0002'), ('outsider', 'P0002'), ('suspended', '42501'), ('admin', '42501'),
    ('foreign', '42501'), ('asha', '42501')) v(who, days);

-- Marking a class
SELECT is(pg_temp.mark(who, days, number, marks), outcome, why) FROM (VALUES
    ('teacher', 0, 1, 'asha present, bala absent', 'version 1', 'a teacher marks today''s class'),
    ('teacher', 0, 1, 'asha present, bala absent', 'P1604', 'the same class is not counted twice'),
    ('teacher', 0, 3, 'asha present, bala absent', 'P1604', 'a class of that day cannot be skipped'),
    ('teacher', 0, 2, 'asha late, bala present', 'version 1', 'a second class on the same day is added'),
    ('teacher', 7, 1, 'asha on_duty', 'version 1', 'a teacher has 7 days, and a later joiner may be left out'),
    ('teacher', 8, 1, 'asha absent', 'P1603', 'after 7 days a teacher is refused'),
    ('hodcse', 8, 1, 'asha absent', 'version 1', 'a head may still add that class'),
    ('incharge', 1, 1, 'asha present, bala present', 'P1601', 'a Class In-Charge only reads'),
    ('outsider', 1, 1, 'asha present, bala present', 'P0002', 'for anyone else the class is not found'),
    ('admin', 1, 1, 'asha present, bala present', '42501', 'an administrator does not mark classes'),
    ('teacher', -1, 1, 'asha present, bala present', 'P1602', 'a future day is refused'),
    ('hodcse', 31, 1, 'asha present', 'P1602', 'a day before the term is refused, for a head too'),
    ('teacher', 1, 1, 'asha present', 'P1605', 'everyone who takes the subject by then needs a mark'),
    ('teacher', 1, 1, 'asha present, bala present, farid present', 'P1605', 'a student of another class is refused'),
    ('teacher', 1, 1, 'asha present, bala present, esha present', 'P1605', 'a student who has left is refused'),
    ('hodcse', 28, 1, '', 'P1605', 'a class without any mark is refused, also before anyone had joined'),
    ('teacher', 1, 1, 'asha present, bala sick', '23514', 'only the four marks exist')
    ) v(who, days, number, marks, outcome, why);

-- A class is reached only through its own subject and its own college
SELECT throws_ok(format('SELECT public.%s(pg_temp.id(%L), pg_temp.id(%L), pg_temp.id(%L), pg_temp.held(0, 1)%s)', f, who, college, class, rest),
                 'P0002', NULL, f || ' does not find a class of ' || what)
FROM (VALUES ('hodmaths', 'college', 'a_calc', 'another subject'), ('foreign', 'other', 'a_prog', 'another college')) v(who, college, class, what)
CROSS JOIN (VALUES ('read_class_attendance_session', ''), ('correct_class_attendance', ', 1, ''{}'''), ('remove_class_attendance', ', 1')) w(f, rest);

-- Counting: Asha has present, late, on duty and absent; Bala absent and present
SELECT is((SELECT string_agg(public.class_attendance_is_low(attended, held)::text, ' ') FROM (VALUES (0, 0), (74, 99), (74, 98), (3, 4)) v(attended, held)),
          'false true false false', 'below 75 percent is low; 75 percent and no classes at all are not');
SELECT results_eq(
    $$SELECT s ->> 'register_number', (s ->> 'held_count')::int, (s ->> 'attended_count')::int, (s ->> 'is_low')::boolean
      FROM jsonb_array_elements(pg_temp.sheet('incharge') -> 'students') s$$,
    $$VALUES ('REG-asha', 4, 3, false), ('REG-bala', 2, 1, true), ('REG-esha', 0, 0, false), ('REG-chitra', 0, 0, false)$$,
    'late and on duty count as attended, exactly 75 percent is enough, and classes before joining do not count');
SELECT results_eq(
    $$SELECT current_date - (s ->> 'held_on')::date, s ->> 'class_number', s ->> 'classes_that_day', (s ->> 'can_change')::boolean,
             concat_ws(' ', s #>> '{counts,present}', s #>> '{counts,absent}', s #>> '{counts,late}', s #>> '{counts,on_duty}')
      FROM jsonb_array_elements(pg_temp.sheet('teacher') -> 'sessions') s$$,
    $$VALUES (0, '2', '2', true, '1 0 1 0'), (0, '1', '2', true, '1 1 0 0'), (7, '1', '1', true, '0 0 0 1'), (8, '1', '1', false, '0 1 0 0')$$,
    'classes are listed newest first with their marks, and a teacher can no longer change the oldest');
SELECT is((SELECT bool_or((s ->> 'can_change')::boolean) FROM jsonb_array_elements(pg_temp.sheet('incharge') -> 'sessions') s),
          false, 'a Class In-Charge can change none of them');
SELECT ok(NOT (pg_temp.sheet('teacher') #> '{students,0}') ? 'email', 'the attendance list carries no email addresses');

-- What a student sees
SELECT results_eq(
    $$SELECT s ->> 'subject_code', (s ->> 'held_count')::int, (s ->> 'attended_count')::int, (s ->> 'is_low')::boolean
      FROM jsonb_array_elements(pg_temp.own('asha')) s$$,
    $$VALUES ('CALC', 0, 0, false), ('ELEC', 0, 0, false), ('PROG', 4, 3, false)$$,
    'a student sees every subject they take, with the numbers their teacher sees');
SELECT is(pg_temp.own('bala') @> '[{"subject_code": "PROG", "held_count": 2, "attended_count": 1, "is_low": true}]', true,
          'a student is told when they are below 75 percent');
SELECT results_eq(
    $$SELECT current_date - (c ->> 'held_on')::date, c ->> 'class_number', c ->> 'mark'
      FROM jsonb_array_elements(pg_temp.own_subject('bala', 'a_prog') -> 'classes') c$$,
    $$VALUES (0, '2', 'present'), (0, '1', 'absent')$$, 'a student reads their own mark of each class');
SELECT is(pg_temp.own_subject('bala', 'a_prog') @> '{"teacher_days": 7, "minimum_percent": 75}', true, 'with the rules that apply');
SELECT throws_ok($$SELECT pg_temp.own_subject('farid', 'a_prog')$$, 'P0002', NULL, 'a subject the student does not take is not found');
SELECT throws_ok(format('SELECT pg_temp.own(%L)', who), '42501', NULL, who || ' has no attendance of their own')
FROM unnest(ARRAY['teacher', 'admin']) who;

-- Correcting a class
SELECT is(pg_temp.correct(who, days, number, version, marks), outcome, why) FROM (VALUES
    ('teacher', 0, 1, 1, 'bala late', 'version 2', 'a teacher corrects one mark'),
    ('teacher', 0, 1, 1, 'bala present', 'P1606', 'a correction made on an old copy is refused'),
    ('teacher', 0, 1, 2, 'asha present, bala late', 'version 2', 'nothing changes when nothing differs'),
    ('teacher', 0, 1, 2, 'farid present', 'P1605', 'a student of another class cannot be added'),
    ('teacher', 0, 1, 2, 'asha -', 'P1605', 'a mark that has to be there cannot be taken back'),
    ('teacher', 7, 1, 1, 'bala absent', 'version 2', 'someone who joined later may be given a mark'),
    ('teacher', 7, 1, 2, 'bala -', 'version 3', 'and that mark may be taken back'),
    ('teacher', 8, 1, 1, 'asha present', 'P1603', 'after 7 days a teacher cannot correct'),
    ('hodcse', 8, 1, 1, 'asha present', 'version 2', 'a head can'),
    ('incharge', 0, 1, 2, 'asha absent', 'P1601', 'a Class In-Charge cannot')) v(who, days, number, version, marks, outcome, why);
SELECT results_eq(
    $$SELECT days, c ->> 'name', c ->> 'mark_before', c ->> 'mark_after', c ->> 'changed_as', c ->> 'changed_by_name'
      FROM unnest(ARRAY[0, 8]) days, jsonb_array_elements(pg_temp.one('incharge', pg_temp.held(days, 1)) -> 'changes') c$$,
    $$VALUES (0, 'Bala Test', 'absent', 'late', 'teacher', 'Teacher Test'), (8, 'Asha Test', 'absent', 'present', 'head', 'Hodcse Test')$$,
    'every correction keeps who made it, as whom, and the mark before');
SELECT results_eq(
    $$SELECT s ->> 'name', s ->> 'mark', current_date - (s ->> 'joined_on')::date
      FROM jsonb_array_elements(pg_temp.one('teacher', pg_temp.held(7, 1)) -> 'students') s$$,
    $$VALUES ('Asha Test', 'on_duty', 25), ('Bala Test', NULL, 3)$$, 'a class lists who takes it now, with or without a mark');

-- Removing a class
CREATE TEMP TABLE wrong ON COMMIT DROP AS SELECT pg_temp.held(0, 1) AS session_id;
SELECT is(pg_temp.remove(who, days, 1, version), outcome, why) FROM (VALUES
    ('incharge', 0, 2, 'P1601', 'a Class In-Charge cannot remove a class'), ('teacher', 0, 1, 'P1606', 'nor can an old copy'),
    ('teacher', 8, 2, 'P1603', 'nor a teacher after 7 days'), ('teacher', 0, 2, 'version 3', 'a teacher removes a class marked by mistake')
    ) v(who, days, version, outcome, why);
SELECT is(pg_temp.sheet('teacher') #> '{sessions,0}' @> '{"class_number": 1, "classes_that_day": 1, "counts": {"late": 1}}', true,
          'the other class of that day is now the first of one');
SELECT is((SELECT s ->> 'held_count' FROM jsonb_array_elements(pg_temp.own('asha')) s WHERE s ->> 'subject_code' = 'PROG'), '3',
          'a removed class no longer counts');
SELECT throws_ok($$SELECT pg_temp.one('teacher', session_id) FROM wrong$$, 'P0002', NULL, 'a removed class is not found');
SELECT throws_ok($$SELECT public.remove_class_attendance(pg_temp.id('teacher'), pg_temp.id('college'), pg_temp.id('a_prog'), session_id, 3) FROM wrong$$,
                 'P0002', NULL, 'and cannot be changed');
SELECT is((SELECT count(*) FROM class_attendance_marks m JOIN wrong w ON w.session_id = m.session_id), 2::bigint, 'its record is kept');
SELECT is(pg_temp.mark('teacher', 0, 2, 'asha present, bala absent'), 'version 1', 'another class can take its place');

-- Leaving the college, or moving to another section, keeps the record. Bala is at
-- 50 percent now, but is no longer pointed out.
UPDATE students SET is_active = false WHERE student_id = pg_temp.id('student_bala');
SELECT is(pg_temp.sheet('teacher') -> 'students' @> '[{"name": "Bala Test", "held_count": 2, "attended_count": 1, "is_low": false}]', true,
          'a student who has left is still listed');
UPDATE students SET is_active = true WHERE student_id = pg_temp.id('student_bala');
DELETE FROM student_offering_enrollments WHERE semester_registration_id = pg_temp.id('reg_bala');
UPDATE student_semester_registrations SET academic_section_id = pg_temp.id('sec_b'), status = 'assigned', registered_at = NULL
WHERE semester_registration_id = pg_temp.id('reg_bala');
SELECT is((SELECT jsonb_agg(s - ARRAY(SELECT jsonb_object_keys(s) EXCEPT SELECT unnest(ARRAY['subject_code', 'is_enrolled', 'held_count', 'is_low'])))
           FROM jsonb_array_elements(pg_temp.own('bala')) s),
          '[{"subject_code": "PROG", "is_enrolled": false, "held_count": 2, "is_low": false}]'::jsonb, 'the student keeps the classes they attended');
SELECT is(pg_temp.one('teacher', pg_temp.held(0, 1)) -> 'students' @> '[{"name": "Bala Test", "mark": "present", "in_class": false}]', true,
          'the class keeps the mark of a student who has moved');
SELECT is(pg_temp.mark('teacher', 1, 1, 'asha present'), 'version 1', 'a student who has moved is no longer expected');
SELECT throws_ok($$DELETE FROM students WHERE student_id = pg_temp.id('student_bala')$$, '23503', NULL, 'a student with attendance cannot be deleted');

-- Every command is in the audit log
SELECT results_eq(
    $$SELECT action, count(*) FROM admin_audit_log
      WHERE table_name = 'class_attendance_sessions' AND institution_id = pg_temp.id('college') GROUP BY action ORDER BY action$$,
    $$VALUES ('class.attendance.correct', 4::bigint), ('class.attendance.mark', 6::bigint), ('class.attendance.remove', 1::bigint)$$,
    'what changed a class is logged, and what was refused or changed nothing is not');

-- The first and the last days of a term
UPDATE semesters SET start_date = current_date - 3 WHERE semester_id = pg_temp.id('term');
SELECT is(pg_temp.days('teacher') || ', ' || pg_temp.days('hodcse'), '-3 to 0, -3 to 0', 'nobody adds a class from before the term');
UPDATE semesters SET start_date = current_date - 30, end_date = current_date - 3 WHERE semester_id = pg_temp.id('term');
SELECT is(pg_temp.days('teacher'), '-7 to -3', 'a teacher has 7 days for the last classes of a term');
UPDATE semesters SET end_date = current_date - 9 WHERE semester_id = pg_temp.id('term');
SELECT is(pg_temp.days('teacher') || ', ' || pg_temp.days('hodcse'), 'only reads, -30 to -9', 'and after that only a head adds one');
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);
SELECT is(pg_temp.days('teacher') || ' ' || pg_temp.mark('teacher', 10, 1, 'asha present'), '42501 42501', 'only the backend may ask');
SELECT * FROM finish();
ROLLBACK;
