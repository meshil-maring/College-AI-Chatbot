-- Who may open a class and who is listed in it (20261212000000_my_class_access.sql and
-- 20261212010000_my_class_reads.sql), and a member's own appointments
-- (20261212020000_my_responsibilities.sql).
-- Run against the local stack only: `supabase test db --local` (never --linked).
-- Everything runs in one transaction and is rolled back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;
SELECT plan(37);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

\ir ../fixtures/college.psql

CREATE FUNCTION pg_temp.overview(p_who text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_my_classes(pg_temp.id(p_who), pg_temp.id('college'));
$$;
CREATE FUNCTION pg_temp.class(p_who text, p_class text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_my_class(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id(p_class));
$$;
CREATE FUNCTION pg_temp.duties(p_who text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_my_responsibilities(pg_temp.id(p_who), pg_temp.id('college'));
$$;
CREATE FUNCTION pg_temp.section(p_who text, p_section text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT public.read_my_class_section(pg_temp.id(p_who), pg_temp.id('college'), pg_temp.id(p_section));
$$;
-- The classes or sections someone can open; the rest answer "not found".
CREATE FUNCTION pg_temp.opens(p_who text, p_kind text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE v_name text; v_open text[] := '{}';
BEGIN
    FOREACH v_name IN ARRAY CASE p_kind WHEN 'class' THEN ARRAY['a_calc', 'a_elec', 'a_prog', 'b_prog']
                                        ELSE ARRAY['sec_a', 'sec_b'] END LOOP
        BEGIN
            EXECUTE format('SELECT pg_temp.%I(%L, %L)', p_kind, p_who, v_name);
            v_open := v_open || v_name;
        EXCEPTION WHEN no_data_found THEN NULL;
        END;
    END LOOP;
    RETURN array_to_string(v_open, ' ');
END;
$$;
CREATE FUNCTION pg_temp.names(p_rows jsonb) RETURNS text LANGUAGE sql AS $$
    SELECT string_agg(split_part(r ->> 'name', ' ', 1) || CASE WHEN (r ->> 'is_registered')::boolean THEN '' ELSE '?' END, ' ' ORDER BY n)
    FROM jsonb_array_elements(p_rows) WITH ORDINALITY v(r, n);
$$;

-- Who may call the functions
SELECT is((SELECT string_agg(role || ': ' || p.proname, ', ' ORDER BY role, p.proname)
           FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           CROSS JOIN unnest(ARRAY['anon', 'authenticated', 'service_role']) role
           WHERE n.nspname = 'public' AND (p.proname ~ '^(read_)?my_(class|responsib)' OR p.proname = 'teaching_in_effect')
             AND has_function_privilege(role, p.oid, 'EXECUTE')),
          'service_role: read_my_class, service_role: read_my_class_section, service_role: read_my_classes, '
          'service_role: read_my_responsibilities', 'only the backend can call the four reads, and nothing else');

-- Who opens what
SELECT is(pg_temp.opens(who, 'class'), classes, who || ' opens classes: ' || COALESCE(NULLIF(classes, ''), 'none'))
FROM (VALUES ('teacher', 'a_prog'), ('incharge', 'a_calc a_elec a_prog'), ('hodcse', 'a_calc a_elec a_prog b_prog'),
             ('hodmaths', 'a_calc'), ('former', ''), ('expired', ''), ('later', ''), ('outsider', '')) v(who, classes);
SELECT results_eq(
    $$SELECT who, pg_temp.opens(who, 'section') FROM unnest(ARRAY['hodcse', 'hodmaths', 'incharge', 'outsider', 'teacher']) who$$,
    $$VALUES ('hodcse', 'sec_a sec_b'), ('hodmaths', ''), ('incharge', 'sec_a'), ('outsider', ''), ('teacher', '')$$,
    'whole sections open only for their Class In-Charge and their department''s head');
SELECT throws_ok(format('SELECT pg_temp.overview(%L)', who), '42501', NULL, who || ' is refused')
FROM unnest(ARRAY['suspended', 'admin', 'foreign', 'asha']) who;
SELECT throws_ok($$SELECT public.read_my_class(pg_temp.id('foreign'), pg_temp.id('other'), pg_temp.id('a_prog'))$$,
                 'P0002', NULL, 'a class of another college is not found');

-- The overview
SELECT results_eq(
    $$SELECT c ->> 'subject_code', c ->> 'status', (c ->> 'can_open')::boolean
      FROM jsonb_array_elements(pg_temp.overview('teacher') -> 'teaching') c ORDER BY 1$$,
    $$VALUES ('CALC', 'pending', false), ('PROG', 'active', true)$$, 'a teacher sees a class awaiting approval but cannot open it');
SELECT is(pg_temp.overview('later') #>> '{teaching,0,status}', 'upcoming', 'teaching that starts later is listed as upcoming');
SELECT is(pg_temp.overview('outsider') - 'institution_id'::text,
          '{"teaching": [], "sections": [], "department_classes": []}'::jsonb, 'a member without classes gets empty lists');
SELECT is((SELECT string_agg(c ->> 'subject_code', ' ') FROM jsonb_array_elements(pg_temp.overview('hodmaths') -> 'department_classes') c),
          'CALC', 'a head sees their subject taught in another department''s section');
SELECT results_eq(
    $$SELECT s ->> 'section_name', s ->> 'class_in_charge_name', (s ->> 'registered_count')::int, (s ->> 'not_registered_count')::int
      FROM jsonb_array_elements(pg_temp.overview('hodcse') -> 'sections') s$$,
    $$VALUES ('Section A', 'Incharge Test', 2, 1), ('Section B', NULL, 1, 0)$$,
    'sections report their Class In-Charge and count only students who have not left');

-- A member's own appointments. Robotics had a coordinator who was replaced and
-- Calculus has one whose term ran out yesterday; Section B the same for its Class
-- In-Charge. Computer Science has a second head; another department was closed.
INSERT INTO member_responsibilities (institution_id, faculty_user_id, responsibility, course_id, academic_section_id,
    starts_on, planned_end_on, assigned_by, ended_by, ended_at)
SELECT pg_temp.id('college'), pg_temp.id(who), CASE WHEN course IS NULL THEN 'class_in_charge' ELSE 'subject_coordinator' END,
       pg_temp.id('course_' || course), pg_temp.id('sec_' || section), current_date - 20, current_date + ends,
       pg_temp.id('admin'), CASE WHEN replaced THEN pg_temp.id('admin') END, CASE WHEN replaced THEN now() END
FROM (VALUES ('incharge', 'prog', NULL, 30, false), ('former', 'elec', NULL, NULL, true), ('expired', 'calc', NULL, -1, false),
             ('former', NULL, 'b', NULL, true), ('expired', NULL, 'b', -1, false)) v(who, course, section, ends, replaced);
INSERT INTO departments (department_id, institution_id, name, code) VALUES (pg_temp.id('closed'), pg_temp.id('college'), 'closed', 'CLOSED');
INSERT INTO department_heads (institution_id, department_id, faculty_user_id, starts_on, assigned_by)
SELECT pg_temp.id('college'), pg_temp.id(d), pg_temp.id(who), current_date - 5, pg_temp.id('admin')
FROM (VALUES ('cse', 'outsider'), ('closed', 'later')) v(d, who);
UPDATE departments SET is_active = false WHERE department_id = pg_temp.id('closed');
SELECT results_eq(
    $$SELECT r ->> 'responsibility', r ->> 'target_name', r #>> '{section,batch_name}', (r ->> 'planned_end_on')::date
      FROM jsonb_array_elements(pg_temp.duties('incharge')) r$$,
    $$VALUES ('class_in_charge', 'Section A', 'CSE batch', NULL), ('subject_coordinator', 'Programming', NULL, current_date + 30)$$,
    'a member sees their section and the subject they coordinate');
SELECT is(pg_temp.duties('hodcse'), jsonb_build_array(jsonb_build_object('responsibility', 'head_of_department', 'target_code', 'CSE',
          'target_name', 'cse', 'section', NULL, 'starts_on', current_date, 'planned_end_on', NULL)),
          'a head sees their own appointment, not the second head''s');
SELECT is((SELECT string_agg(pg_temp.duties(who)::text, ' ') FROM unnest(ARRAY['former', 'expired', 'later', 'teacher']) who),
          '[] [] [] []', 'ended and expired appointments and a closed department are left out, and teaching is not an appointment');
SELECT throws_ok(format('SELECT pg_temp.duties(%L)', who), '42501', NULL, who || ' has no appointments to read')
FROM unnest(ARRAY['suspended', 'admin', 'foreign']) who;

-- The student lists
SELECT is(pg_temp.names(pg_temp.class('teacher', 'a_prog') -> 'students'), 'Asha Bala Esha Chitra?',
          'a class lists registered students, then those not registered yet, without anyone who left before registering');
SELECT is(pg_temp.names(pg_temp.class('incharge', 'a_elec') -> 'students'), 'Asha Chitra?',
          'an optional class lists only the registered students who chose it');
SELECT is((pg_temp.class('teacher', 'a_prog') #> '{students,2}') - 'student_id'::text,
          '{"name": "Esha Test", "email": "esha@classes.test", "is_registered": true, "register_number": "REG-esha",
            "student_status": "inactive", "university_roll_number": "ROLL-esha"}'::jsonb, 'a student row carries only class list details');

-- Terms are current, upcoming or earlier by date
SELECT is(pg_temp.class('teacher', 'a_prog') ->> 'period', 'current', 'a running term is current');
UPDATE semesters SET start_date = current_date + 1 WHERE semester_id = pg_temp.id('term');
SELECT is(pg_temp.class('teacher', 'a_prog') ->> 'period', 'upcoming', 'a term that has not started is upcoming');
UPDATE semesters SET start_date = current_date - 30, end_date = current_date - 1 WHERE semester_id = pg_temp.id('term');
SELECT is(pg_temp.class('teacher', 'a_prog') ->> 'period', 'earlier', 'a finished term is earlier and its class still opens');

-- Access follows the records at once. Only a class without enrolments can be withdrawn.
DELETE FROM student_offering_enrollments WHERE academic_offering_id = pg_temp.id('a_elec');
UPDATE academic_offerings SET is_active = false WHERE academic_offering_id = pg_temp.id('a_elec');
SELECT is(pg_temp.opens('incharge', 'class'), 'a_calc a_prog', 'a withdrawn subject class no longer opens');
DELETE FROM student_offering_enrollments WHERE semester_registration_id = pg_temp.id('reg_bala');
UPDATE student_semester_registrations SET academic_section_id = pg_temp.id('sec_b'), status = 'assigned', registered_at = NULL
WHERE semester_registration_id = pg_temp.id('reg_bala');
SELECT is(pg_temp.names(pg_temp.section('hodcse', 'sec_b') -> 'students'), 'Farid Bala?', 'a transferred student waits in the new section');
UPDATE department_heads SET ended_at = now(), ended_by = pg_temp.id('admin') WHERE faculty_user_id = pg_temp.id('hodcse');
SELECT is(pg_temp.opens('hodcse', 'class') || pg_temp.opens('hodcse', 'section'), '', 'access ends with the Head of Department appointment');
SELECT is(pg_temp.duties('hodcse'), '[]'::jsonb, 'an ended appointment leaves the member''s own list');
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);
SELECT throws_ok($$SELECT pg_temp.overview('teacher')$$, '42501', NULL, 'only the backend may ask');
SELECT * FROM finish();
ROLLBACK;
