-- Who may add, mark, publish and correct an assessment, when students see it, and how
-- marks are added up (20261230000000_class_assessments.sql,
-- 20261230010000_class_assessment_reads.sql and 20261230020000_class_assessment_commands.sql).
-- Run against the local stack only: `supabase test db --local` (never --linked).
-- Everything runs in one transaction and is rolled back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;
SELECT plan(102);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

\ir ../fixtures/college.psql

-- The class is Programming in Section A. Asha joined it with the term, Bala three
-- days ago; Esha has left and Chitra has not registered.
UPDATE student_offering_enrollments SET enrolled_at = now() - CASE
    WHEN semester_registration_id = pg_temp.id('reg_bala') THEN interval '3 days' ELSE interval '25 days' END;

-- Marks by name, as in 'asha 17.5, bala absent'. A dash is no mark.
CREATE FUNCTION pg_temp.marks(p_marks text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT COALESCE(jsonb_object_agg(pg_temp.id('student_' || split_part(m, ' ', 1)), CASE split_part(m, ' ', 2)
        WHEN '-' THEN 'null' WHEN 'absent' THEN '"absent"' ELSE split_part(m, ' ', 2) END::jsonb), '{}')
    FROM unnest(string_to_array(p_marks, ', ')) m;
$$;
CREATE FUNCTION pg_temp.test(p_name text) RETURNS uuid LANGUAGE sql AS $$
    SELECT assessment_id FROM class_assessments WHERE name = p_name AND removed_at IS NULL;
$$;
-- The commands answer with the version they leave, or the code they are refused with.
CREATE FUNCTION pg_temp.add(p_who text, p_name text, p_days int, p_maximum numeric, p_pass numeric, p_kind text DEFAULT 'test')
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN 'version ' || (public.create_class_assessment(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'),
        p_name, p_kind, current_date - p_days, p_maximum, p_pass) ->> 'version');
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;
CREATE FUNCTION pg_temp.edit(p_who text, p_test text, p_version int, p_name text, p_days int, p_maximum numeric, p_pass numeric)
RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN 'version ' || (public.update_class_assessment(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'),
        pg_temp.test(p_test), p_version, p_name, 'test', current_date - p_days, p_maximum, p_pass) ->> 'version');
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;
CREATE FUNCTION pg_temp.save(p_who text, p_test text, p_version int, p_marks text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN 'version ' || (public.save_class_assessment_marks(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'),
        pg_temp.test(p_test), p_version, pg_temp.marks(p_marks)) ->> 'version');
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;
-- Publish or remove.
CREATE FUNCTION pg_temp.run(p_command text, p_who text, p_test text, p_version int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_result jsonb;
BEGIN
    EXECUTE format('SELECT public.%I($1, $2, $3, $4, $5)', p_command || '_class_assessment') INTO v_result
    USING pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'), pg_temp.test(p_test), p_version;
    RETURN 'version ' || (v_result ->> 'version');
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;
CREATE FUNCTION pg_temp.sheet(p_who text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_class_assessments(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'));
$$;
CREATE FUNCTION pg_temp.one(p_who text, p_test uuid) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_class_assessment(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id('a_prog'), p_test);
$$;
CREATE FUNCTION pg_temp.own(p_who text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_my_marks(pg_temp.id(p_who), pg_temp.id('college')) -> 'subjects';
$$;
-- What a student sees of Programming: the total, then each assessment.
CREATE FUNCTION pg_temp.prog(p_who text) RETURNS text LANGUAGE sql AS $$
    SELECT concat(s ->> 'total', '/', s ->> 'total_maximum', (
        SELECT string_agg(format('; %s %s', a ->> 'name', a ->> 'mark'), '' ORDER BY n)
        FROM jsonb_array_elements(s -> 'assessments') WITH ORDINALITY x(a, n)))
    FROM jsonb_array_elements(pg_temp.own(p_who)) s WHERE s ->> 'subject_code' = 'PROG';
$$;
CREATE FUNCTION pg_temp.opens(p_who text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_temp.sheet(p_who);
    RETURN 'opens';
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;

-- The functions are the only way in
SELECT is((SELECT string_agg(role || ': ' || p.proname, ', ' ORDER BY role, p.proname)
           FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           CROSS JOIN unnest(ARRAY['anon', 'authenticated', 'service_role']) role
           WHERE n.nspname = 'public' AND p.proname ~ 'assessment|my_marks' AND has_function_privilege(role, p.oid, 'EXECUTE')),
          'service_role: create_class_assessment, service_role: publish_class_assessment, service_role: read_class_assessment, '
          'service_role: read_class_assessments, service_role: read_my_marks, service_role: remove_class_assessment, '
          'service_role: save_class_assessment_marks, service_role: update_class_assessment',
          'only the backend can call the three reads and five commands, and nothing else');
SELECT is_empty(
    $$SELECT role, t FROM unnest(ARRAY['anon', 'authenticated', 'service_role']) role
      CROSS JOIN unnest(ARRAY['class_assessments', 'class_assessment_marks', 'class_assessment_changes']) t
      WHERE has_table_privilege(role, 'public.' || t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE')$$,
    'no API role can touch the assessment tables');
SELECT is(pg_temp.opens(who), outcome, who || ': ' || outcome) FROM (VALUES
    ('teacher', 'opens'), ('incharge', 'opens'), ('hodcse', 'opens'), ('hodmaths', 'P0002'), ('former', 'P0002'), ('expired', 'P0002'),
    ('later', 'P0002'), ('outsider', 'P0002'), ('suspended', '42501'), ('admin', '42501'), ('foreign', '42501'), ('asha', '42501')) v(who, outcome);

-- Adding an assessment
SELECT is(pg_temp.add(who, name, days, maximum, pass), outcome, why) FROM (VALUES
    ('teacher', ' Test 1 ', 2, 20, 8, 'version 1', 'the subject teacher adds a test'),
    ('teacher', 'test 1', 1, 20, 8, '23505', 'a name is used once in a class'),
    ('teacher', 'Early', 10, 30, NULL, 'version 1', 'a pass mark is optional'),
    ('hodcse', 'Other', 2, 20, 8, 'P1701', 'a head does not add tests'),
    ('incharge', 'Other', 2, 20, 8, 'P1701', 'nor does a Class In-Charge'),
    ('outsider', 'Other', 2, 20, 8, 'P0002', 'for anyone else the class is not found'),
    ('admin', 'Other', 2, 20, 8, '42501', 'an administrator does not add tests'),
    ('teacher', 'Other', -1, 20, 8, 'P1702', 'a future day is refused'),
    ('teacher', 'Other', 31, 20, 8, 'P1702', 'and a day before the term'),
    ('teacher', ' ', 2, 20, 8, '23514', 'a name is needed'),
    ('teacher', 'Other', 2, 0, NULL, '23514', 'a maximum is above 0'),
    ('teacher', 'Other', 2, 20, 21, '23514', 'a pass mark is within the maximum')) v(who, name, days, maximum, pass, outcome, why);
SELECT is(pg_temp.add('teacher', 'Other', 2, 20, 8, 'final'), '23514', 'a final result is not one of the kinds');

-- Entering marks in a draft
SELECT is(pg_temp.save(who, 'Test 1', version, marks), outcome, why) FROM (VALUES
    ('teacher', 1, 'asha 17.5', 'version 2', 'some marks may be saved first'),
    ('teacher', 1, 'bala 9', 'P1705', 'marks entered on an old copy are refused'),
    ('teacher', 2, 'asha 17.50', 'version 2', 'nothing changes when nothing differs'),
    ('teacher', 2, 'bala 20.5', 'P1706', 'a mark above the maximum is refused'),
    ('teacher', 2, 'bala -1', 'P1706', 'and below 0'),
    ('teacher', 2, 'bala 7.125', 'P1706', 'and with more than two decimals'),
    ('teacher', 2, 'bala "late"', 'P1706', 'and a word other than absent'),
    ('teacher', 2, 'bala true', 'P1706', 'and anything else'),
    ('teacher', 2, 'farid 9', 'P1704', 'a student of another class is refused'),
    ('teacher', 2, 'esha 9', 'P1704', 'a student who has left is refused'),
    ('hodcse', 2, 'bala 9', 'P1701', 'a head does not enter marks in a draft'),
    ('incharge', 2, 'bala 9', 'P1701', 'nor does a Class In-Charge')) v(who, version, marks, outcome, why);
SELECT is(pg_temp.sheet('hodcse') #> '{assessments,0}' @> '{"name": "Test 1", "published_at": null, "can_change": false,
    "scored_count": 1, "absent_count": 0, "missing_count": 1, "average": 17.5}', true, 'a head sees the draft and who is still missing');
SELECT is(pg_temp.prog('asha'), '0/0', 'a student sees nothing of a draft');
SELECT is((SELECT sum((s ->> 'marked_count')::int) FROM jsonb_array_elements(pg_temp.sheet('teacher') -> 'students') s), 0::bigint,
          'and a draft is in nobody''s total');

-- Publishing
SELECT is(pg_temp.run('publish', 'teacher', 'Early', 1), 'P1707', 'a test without marks cannot be published');
SELECT is(pg_temp.run('publish', 'teacher', 'Test 1', 2), 'P1707', 'nor while someone has no mark');
SELECT is(pg_temp.save('teacher', 'Test 1', 2, 'asha -, bala absent'), 'version 3', 'a mark in a draft may be taken back');
SELECT is(pg_temp.save('teacher', 'Test 1', 3, 'asha 17.5'), 'version 4', 'and entered again');
SELECT is(pg_temp.run('publish', 'hodcse', 'Test 1', 4), 'P1701', 'a head does not publish');
SELECT is(pg_temp.run('publish', 'teacher', 'Test 1', 3), 'P1705', 'an old copy is not published');
SELECT is(pg_temp.run('publish', 'teacher', 'Test 1', 4), 'version 5', 'the teacher publishes');
SELECT is(pg_temp.run('publish', 'teacher', 'Test 1', 5), 'P1708', 'only once');
SELECT is(pg_temp.save('teacher', 'Early', 1, 'asha 12'), 'version 2', 'an earlier test is marked');
SELECT is(pg_temp.run('publish', 'teacher', 'Early', 2), 'version 3', 'someone who joined after that day may have no mark');
SELECT is((SELECT count(*) FROM class_assessment_changes), 0::bigint, 'marks of a draft are not corrections');

-- Adding up: absent counts as 0, and a test without a mark does not count
SELECT is(pg_temp.prog('asha'), '29.5/50; Test 1 17.5; Early 12', 'a student sees each mark and the sum');
SELECT is(pg_temp.prog('bala'), '0/20; Test 1 absent', 'absent is shown as absent and counts as 0');
SELECT is(pg_temp.own('bala') @> '[{"subject_code": "PROG", "assessments": [{"pass_mark": 8, "is_below_pass": true}]}]', true,
          'a student is told when they are below the pass mark');
SELECT is(pg_temp.own('asha') @> '[{"subject_code": "PROG", "assessments": [{"name": "Early", "pass_mark": null, "is_below_pass": false}]}]', true,
          'without a pass mark nobody is below it');
SELECT is((SELECT string_agg(s ->> 'subject_code', ' ') FROM jsonb_array_elements(pg_temp.own('asha')) s), 'CALC ELEC PROG', 'every subject they take is listed');
SELECT is((SELECT array_agg(DISTINCT k ORDER BY k) FROM jsonb_array_elements(pg_temp.own('asha')) s, jsonb_array_elements(s -> 'assessments') a, jsonb_object_keys(a) k),
          ARRAY['assessment_id', 'held_on', 'is_below_pass', 'kind', 'mark', 'maximum', 'name', 'pass_mark', 'published_at'], 'a student gets nothing about the rest of the class');
SELECT is((SELECT array_agg(DISTINCT a -> 'published_at') <@ (SELECT array_agg(t -> 'published_at') FROM jsonb_array_elements(pg_temp.sheet('teacher') -> 'assessments') t)
             AND public.read_my_marks(pg_temp.id('asha'), pg_temp.id('college')) -> 'teacher_days' = '7'
           FROM jsonb_array_elements(pg_temp.own('asha')) s, jsonb_array_elements(s -> 'assessments') a),
          true, 'a student is told when each was published and how long the teacher may correct it');
SELECT results_eq(
    $$SELECT s ->> 'register_number', s ->> 'marked_count', s ->> 'total', s ->> 'total_maximum' FROM jsonb_array_elements(pg_temp.sheet('incharge') -> 'students') s$$,
    $$VALUES ('REG-asha', '2', '29.5', '50'), ('REG-bala', '1', '0', '20'), ('REG-esha', '0', '0', '0'), ('REG-chitra', '0', '0', '0')$$,
    'the class shows the same totals');
SELECT is(pg_temp.sheet('teacher') #> '{assessments,0}' @> '{"average": 17.5, "scored_count": 1, "absent_count": 1, "below_pass_count": 1, "missing_count": 0}',
          true, 'the average is of those who took part');
SELECT ok(NOT (pg_temp.sheet('teacher') #> '{students,0}') ? 'email', 'the list carries no email addresses');
SELECT throws_ok(format('SELECT pg_temp.own(%L)', who), '42501', NULL, who || ' has no marks of their own') FROM unnest(ARRAY['teacher', 'admin']) who;

-- Correcting published marks
SELECT is(pg_temp.save(who, test, version, marks), outcome, why) FROM (VALUES
    ('teacher', 'Test 1', 5, 'bala 6', 'version 6', 'a teacher corrects a published mark'),
    ('teacher', 'Test 1', 6, 'bala -', 'P1704', 'a published mark that has to be there cannot be taken back'),
    ('teacher', 'Early', 3, 'bala 10', 'version 4', 'someone who joined later may be given a mark'),
    ('teacher', 'Early', 4, 'bala -', 'version 5', 'and that mark may be taken back'),
    ('incharge', 'Test 1', 6, 'bala 7', 'P1701', 'a Class In-Charge cannot correct')) v(who, test, version, marks, outcome, why);
UPDATE class_assessments SET published_at = now() - interval '7 days' WHERE name = 'Test 1';
SELECT is(pg_temp.save('teacher', 'Test 1', 6, 'bala 7'), 'version 7', 'a teacher has 7 days after publishing');
UPDATE class_assessments SET published_at = now() - interval '8 days' WHERE name = 'Test 1';
SELECT is(pg_temp.save('teacher', 'Test 1', 7, 'bala 8'), 'P1703', 'after 7 days a teacher is refused');
SELECT is(pg_temp.edit('teacher', 'Test 1', 7, 'Test 1', 2, 25, 8), 'P1703', 'also for the maximum');
SELECT is(pg_temp.run('remove', 'teacher', 'Test 1', 7), 'P1703', 'and for removing it');
SELECT is(pg_temp.save('hodcse', 'Test 1', 7, 'bala absent'), 'version 8', 'a head still corrects');
SELECT results_eq(
    $$SELECT c ->> 'name', c ->> 'mark_before', c ->> 'mark_after', c ->> 'changed_as', c ->> 'changed_by_name'
      FROM jsonb_array_elements(pg_temp.one('incharge', pg_temp.test('Test 1')) -> 'changes') c ORDER BY c ->> 'mark_before'$$,
    $$VALUES ('Bala Test', '6', '7', 'teacher', 'Teacher Test'), ('Bala Test', '7', 'absent', 'head', 'Hodcse Test'), ('Bala Test', 'absent', '6', 'teacher', 'Teacher Test')$$,
    'every correction keeps who made it, as whom, and the mark before');
SELECT results_eq(
    $$SELECT s ->> 'name', s ->> 'mark', s ->> 'is_below_pass', s ->> 'in_class' FROM jsonb_array_elements(pg_temp.one('teacher', pg_temp.test('Test 1')) -> 'students') s$$,
    $$VALUES ('Asha Test', '17.5', 'false', 'true'), ('Bala Test', 'absent', 'true', 'true')$$, 'one test lists each student''s mark');

-- Changing what a test is
SELECT is(pg_temp.edit(who, 'Test 1', version, name, days, maximum, pass), outcome, why) FROM (VALUES
    ('hodcse', 8, 'Test 1', 2, 17, 8, 'P1706', 'the maximum cannot go below a mark'),
    ('hodcse', 8, 'Early', 2, 25, 8, '23505', 'a name in use is refused'),
    ('hodcse', 8, 'Test 1', -1, 25, 8, 'P1702', 'a future day is refused'),
    ('incharge', 8, 'Test 1', 2, 25, 8, 'P1701', 'a Class In-Charge changes nothing'),
    ('hodcse', 8, 'Test 1', 2, 25, 10, 'version 9', 'the maximum may be raised')) v(who, version, name, days, maximum, pass, outcome, why);
SELECT is((SELECT record_data #>> '{before,maximum}' FROM admin_audit_log WHERE action = 'class.assessment.update'), '20.00', 'the log keeps what it was');

-- An assessment is reached only through its own subject and its own college
SELECT throws_ok(format('SELECT public.%s(pg_temp.id(%L), pg_temp.id(%L), pg_temp.id(%L), pg_temp.test(''Test 1'')%s)', f, who, college, class, rest),
                 'P0002', NULL, f || ' does not find a test of ' || what)
FROM (VALUES ('hodmaths', 'college', 'a_calc', 'another subject'), ('foreign', 'other', 'a_prog', 'another college')) v(who, college, class, what)
CROSS JOIN (VALUES ('read_class_assessment', ''), ('save_class_assessment_marks', ', 9, ''{}'''), ('publish_class_assessment', ', 9'), ('remove_class_assessment', ', 9')) w(f, rest);

-- Moving to another section, or leaving, keeps the marks
DELETE FROM student_offering_enrollments WHERE semester_registration_id = pg_temp.id('reg_bala');
UPDATE student_semester_registrations SET academic_section_id = pg_temp.id('sec_b'), status = 'assigned', registered_at = NULL
WHERE semester_registration_id = pg_temp.id('reg_bala');
SELECT is(pg_temp.prog('bala'), '0/25; Test 1 absent', 'a student who moved keeps their marks');
SELECT is(pg_temp.one('teacher', pg_temp.test('Test 1')) -> 'students' @> '[{"name": "Bala Test", "mark": "absent", "in_class": false}]', true, 'and so does the class');
SELECT throws_ok($$DELETE FROM students WHERE student_id = pg_temp.id('student_bala')$$, '23503', NULL, 'a student with marks cannot be deleted');

-- Removing
CREATE TEMP TABLE wrong ON COMMIT DROP AS SELECT pg_temp.test('Test 1') AS assessment_id;
SELECT is(pg_temp.run('remove', 'incharge', 'Test 1', 9), 'P1701', 'a Class In-Charge cannot remove a test');
SELECT is(pg_temp.run('remove', 'hodcse', 'Test 1', 9), 'version 10', 'a head removes a published one');
SELECT is(pg_temp.prog('asha'), '12/30; Early 12', 'a removed test no longer counts');
SELECT throws_ok($$SELECT pg_temp.one('teacher', assessment_id) FROM wrong$$, 'P0002', NULL, 'and is not found');
SELECT is((SELECT count(*) FROM class_assessment_marks JOIN wrong USING (assessment_id)), 2::bigint, 'its marks are kept');
SELECT is(pg_temp.add('teacher', 'Test 1', 2, 20, 8), 'version 1', 'its name is free again');

-- What changed something is in the audit log; what was refused or changed nothing is not
SELECT is((SELECT string_agg(action || ' ' || n, ', ' ORDER BY action) FROM (SELECT replace(action, 'class.assessment.', '') AS action, count(*) AS n
           FROM admin_audit_log WHERE table_name = 'class_assessments' AND institution_id = pg_temp.id('college') GROUP BY 1) q),
          'correct 5, create 3, enter 4, publish 2, remove 1, update 1', 'every change is logged');
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);
SELECT is(pg_temp.opens('teacher') || ' ' || pg_temp.add('teacher', 'Other', 2, 20, 8), '42501 42501', 'only the backend may ask');
SELECT * FROM finish();
ROLLBACK;
