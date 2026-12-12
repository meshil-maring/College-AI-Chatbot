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

-- Fixture IDs by name, so the rules below read as sentences.
CREATE FUNCTION pg_temp.id(p_name text) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$
    SELECT md5('my-classes:' || p_name)::uuid;
$$;

-- One college. Computer Science runs B.Tech CSE with sections A and B; its
-- calculus subject belongs to Mathematics. Dates follow today.
INSERT INTO organizations (organization_id, name, organization_code, official_email, contact_information)
VALUES (pg_temp.id('org'), 'Class Org', 'CLSORG', 'org@classes.test', 'n/a');
UPDATE organizations SET status = 'active' WHERE organization_id = pg_temp.id('org');
INSERT INTO institutions (institution_id, name, code, organization_id)
SELECT pg_temp.id(n), n, upper('CLS' || n), pg_temp.id('org') FROM unnest(ARRAY['college', 'other']) n;
UPDATE institutions SET status = 'active' WHERE organization_id = pg_temp.id('org');
INSERT INTO departments (department_id, institution_id, name, code)
SELECT pg_temp.id(n), pg_temp.id('college'), n, upper(n) FROM unnest(ARRAY['cse', 'maths']) n;
INSERT INTO programs (program_id, department_id, name, code, degree_type, duration_years)
VALUES (pg_temp.id('btech'), pg_temp.id('cse'), 'B.Tech CSE', 'BTCSE', 'B.Tech', 4);
INSERT INTO academic_years (academic_year_id, institution_id, name, code, start_date, end_date)
VALUES (pg_temp.id('year'), pg_temp.id('college'), 'This year', 'THIS', current_date - 60, current_date + 300);
INSERT INTO semesters (semester_id, academic_year_id, name, code, semester_number, start_date, end_date)
VALUES (pg_temp.id('term'), pg_temp.id('year'), 'Odd', 'ODD', 1, current_date - 30, current_date + 90);
INSERT INTO program_semesters (program_semester_id, institution_id, program_id, name, code, semester_number)
VALUES (pg_temp.id('sem1'), pg_temp.id('college'), pg_temp.id('btech'), 'Semester 1', 'SEM-1', 1);
INSERT INTO curriculum_versions (curriculum_version_id, institution_id, program_id, academic_year_id, name, version, total_semesters)
VALUES (pg_temp.id('plan'), pg_temp.id('college'), pg_temp.id('btech'), pg_temp.id('year'), 'Plan', '1.0', 8);
INSERT INTO courses (course_id, department_id, name, code, credits)
SELECT pg_temp.id('course_' || code), pg_temp.id(dept), title, upper(code), 4
FROM (VALUES ('prog', 'cse', 'Programming'), ('calc', 'maths', 'Calculus'), ('elec', 'cse', 'Robotics')) v(code, dept, title);
INSERT INTO curriculum_subjects (curriculum_subject_id, institution_id, curriculum_version_id, program_semester_id, course_id, course_type, is_required)
SELECT pg_temp.id('subject_' || code), pg_temp.id('college'), pg_temp.id('plan'), pg_temp.id('sem1'),
       pg_temp.id('course_' || code), CASE code WHEN 'elec' THEN 'elective' ELSE 'core' END, code <> 'elec'
FROM unnest(ARRAY['prog', 'calc', 'elec']) code;
UPDATE curriculum_versions SET status = 'published' WHERE curriculum_version_id = pg_temp.id('plan');
INSERT INTO admission_cohorts (admission_cohort_id, institution_id, program_id, curriculum_version_id, academic_year_id, name, code, start_year, end_year)
SELECT pg_temp.id('batch'), pg_temp.id('college'), pg_temp.id('btech'), pg_temp.id('plan'), pg_temp.id('year'),
       'CSE batch', 'CSEB', y, y + 4 FROM (SELECT extract(year FROM current_date - 60)::int) v(y);
INSERT INTO academic_sections (academic_section_id, institution_id, admission_cohort_id, program_semester_id, semester_id, name, code)
SELECT pg_temp.id('sec_' || s), pg_temp.id('college'), pg_temp.id('batch'), pg_temp.id('sem1'), pg_temp.id('term'),
       'Section ' || upper(s), upper(s) FROM unnest(ARRAY['a', 'b']) s;
INSERT INTO academic_offerings (academic_offering_id, institution_id, academic_section_id, curriculum_subject_id)
SELECT pg_temp.id(s || '_' || code), pg_temp.id('college'), pg_temp.id('sec_' || s), pg_temp.id('subject_' || code)
FROM (VALUES ('a', 'prog'), ('a', 'calc'), ('a', 'elec'), ('b', 'prog')) v(s, code);

-- People: everyone but the admin and the students is Faculty.
CREATE TEMP TABLE people ON COMMIT DROP AS
SELECT n, CASE WHEN n = 'admin' THEN 'admin' WHEN n IN ('asha', 'bala', 'chitra', 'dev', 'esha', 'farid') THEN 'student'
               ELSE 'faculty' END AS role
FROM unnest(ARRAY['admin', 'teacher', 'former', 'expired', 'later', 'incharge', 'hodcse', 'hodmaths', 'outsider',
                  'suspended', 'foreign', 'asha', 'bala', 'chitra', 'dev', 'esha', 'farid']) n;
INSERT INTO auth.users (id, email, instance_id, aud, role)
SELECT pg_temp.id(n), n || '@classes.test', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated' FROM people;
INSERT INTO users (id, auth_user_id, email, first_name, last_name)
SELECT pg_temp.id(n), pg_temp.id(n), n || '@classes.test', initcap(n), 'Test' FROM people ON CONFLICT (id) DO NOTHING;
INSERT INTO user_roles (user_id, role_id, scope_type, scope_id, scope_organization_id)
SELECT pg_temp.id(p.n), r.id, 'institution', pg_temp.id(CASE p.n WHEN 'foreign' THEN 'other' ELSE 'college' END), pg_temp.id('org')
FROM people p JOIN roles r ON r.name = p.role;
UPDATE users SET status = 'suspended' WHERE id = pg_temp.id('suspended');
INSERT INTO department_heads (institution_id, department_id, faculty_user_id, assigned_by)
SELECT pg_temp.id('college'), pg_temp.id(d), pg_temp.id('hod' || d), pg_temp.id('admin') FROM unnest(ARRAY['cse', 'maths']) d;
INSERT INTO member_responsibilities (institution_id, faculty_user_id, responsibility, academic_section_id, starts_on, assigned_by)
VALUES (pg_temp.id('college'), pg_temp.id('incharge'), 'class_in_charge', pg_temp.id('sec_a'), current_date, pg_temp.id('admin'));

-- Programming in Section A: taught now, formerly, until yesterday and from next
-- week. Calculus still waits for the Head of Mathematics.
INSERT INTO teaching_assignments (institution_id, academic_offering_id, faculty_user_id, department_id, status,
    needs_approval, starts_on, planned_end_on, requested_by, ended_by, ended_at)
SELECT pg_temp.id('college'), pg_temp.id(class), pg_temp.id(who), pg_temp.id(dept), status, status = 'pending',
       current_date + starts, current_date + ends, pg_temp.id('admin'),
       CASE status WHEN 'ended' THEN pg_temp.id('admin') END, CASE status WHEN 'ended' THEN now() END
FROM (VALUES ('teacher', 'a_prog', 'cse', 'active', -10, NULL::int), ('teacher', 'a_calc', 'maths', 'pending', 0, NULL),
             ('former', 'a_prog', 'cse', 'ended', -20, NULL), ('expired', 'a_prog', 'cse', 'active', -20, -1),
             ('later', 'a_prog', 'cse', 'active', 7, NULL), ('suspended', 'a_elec', 'cse', 'active', -10, NULL)
     ) v(who, class, dept, status, starts, ends);

-- Section A: Asha and Bala registered (only Asha chose Robotics), Chitra has not
-- registered, Dev left before registering, Esha left after. Farid is in Section B.
INSERT INTO students (student_id, user_id, institution_id, student_number, enrollment_date, register_number,
    university_roll_number, email, approval_status, is_active)
SELECT pg_temp.id('student_' || n), pg_temp.id(n), pg_temp.id('college'), 'SN-' || n, current_date, 'REG-' || n,
       'ROLL-' || n, n || '@classes.test', 'approved', n NOT IN ('dev', 'esha') FROM people WHERE role = 'student';
INSERT INTO student_semester_registrations (semester_registration_id, institution_id, student_id, academic_section_id, semester_id, status, registered_at)
SELECT pg_temp.id('reg_' || n), pg_temp.id('college'), pg_temp.id('student_' || n),
       pg_temp.id(CASE n WHEN 'farid' THEN 'sec_b' ELSE 'sec_a' END), pg_temp.id('term'),
       CASE WHEN n IN ('chitra', 'dev') THEN 'assigned' ELSE 'registered' END,
       CASE WHEN n NOT IN ('chitra', 'dev') THEN now() END FROM people WHERE role = 'student';
INSERT INTO student_offering_enrollments (institution_id, semester_registration_id, academic_offering_id, subject_snapshot)
SELECT pg_temp.id('college'), pg_temp.id('reg_' || n), pg_temp.id(class), '{}'
FROM (VALUES ('asha', 'a_prog'), ('asha', 'a_calc'), ('asha', 'a_elec'), ('bala', 'a_prog'), ('bala', 'a_calc'),
             ('esha', 'a_prog'), ('farid', 'b_prog')) v(n, class);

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
