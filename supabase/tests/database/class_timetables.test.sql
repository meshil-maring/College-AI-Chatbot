-- Who makes, publishes and removes a section's timetable, and which clashes stop it
-- (20261231000000_class_timetables.sql, 20261231020000_class_timetable_reads.sql and
-- 20261231040000_class_timetable_commands.sql).
-- Run against the local stack only: `supabase test db --local` (never --linked).
-- Everything runs in one transaction and is rolled back.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;
SET LOCAL search_path = public, extensions;
SELECT plan(86);
SELECT set_config('request.jwt.claims', '{"role":"service_role"}', true);

\ir ../fixtures/college.psql
\ir ../fixtures/timetable.psql

SELECT pg_temp.day('admin', 0, 'P1 09:00 10:00, P2 10:00 11:00, Tea 11:00 11:15 break, P3 11:15 12:15');
-- Teacher teaches Programming in Section A. In Section B it has no teacher yet.
CREATE FUNCTION pg_temp.teach(p_who text, p_class text, p_from int, p_until int DEFAULT NULL) RETURNS void LANGUAGE sql AS $$
    INSERT INTO teaching_assignments (institution_id, academic_offering_id, faculty_user_id, department_id, status, needs_approval, starts_on, planned_end_on, requested_by)
    VALUES (pg_temp.id('college'), pg_temp.id(p_class), pg_temp.id(p_who), pg_temp.id('cse'), 'active', false, current_date + p_from, current_date + p_until, pg_temp.id('admin'));
$$;
CREATE FUNCTION pg_temp.opens(p_who text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN CASE WHEN (pg_temp.sheet(p_who, 'sec_a') ->> 'can_change')::boolean THEN 'changes' ELSE 'reads' END;
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;
CREATE FUNCTION pg_temp.sections(p_who text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN (SELECT COALESCE(string_agg(concat_ws(' ', s ->> 'section_name', s ->> 'has_draft', s ->> 'clash_count',
                (s ->> 'published_from')::date - current_date), ', ' ORDER BY n), 'none')
            FROM jsonb_array_elements(read_class_timetables(pg_temp.id(p_who), pg_temp.id('college')) -> 'sections') WITH ORDINALITY x(s, n));
EXCEPTION WHEN OTHERS THEN RETURN SQLSTATE;
END;
$$;

-- Who may open one
SELECT is(pg_temp.opens(who), one, who || ' and Section A: ' || one) FROM (VALUES
    ('admin', 'changes'), ('hodcse', 'changes'), ('incharge', 'reads'), ('teacher', 'P0002'), ('hodmaths', 'P0002'),
    ('outsider', 'P0002'), ('suspended', '42501'), ('foreign', '42501'), ('asha', '42501')) v(who, one);
SELECT is(pg_temp.sections(who), listed, who || ' and the list: ' || listed) FROM (VALUES
    ('admin', 'Section A false 0, Section B false 0'), ('hodcse', 'Section A false 0, Section B false 0'), ('hodmaths', 'none'),
    ('teacher', '42501'), ('incharge', '42501'), ('asha', '42501')) v(who, listed);
SELECT throws_ok($$SELECT read_class_timetable(pg_temp.id('foreign'), pg_temp.id('other'), pg_temp.id('sec_a'))$$, 'P0002', NULL, 'another college does not find it');
SELECT is((SELECT string_agg(concat_ws(' ', s ->> 'subject_code', s ->> 'is_required', s ->> 'teacher_names'), ', ' ORDER BY n)
           FROM jsonb_array_elements(pg_temp.sheet('hodcse', 'sec_a') -> 'subjects') WITH ORDINALITY x(s, n)),
          'CALC true [], ELEC false ["Suspended Test"], PROG true ["Later Test", "Teacher Test"]',
          'the subjects are listed with their approved teachers, or none');

-- Saving a draft
SELECT is(pg_temp.save(who, 'sec_a', version, starts, week), outcome, why) FROM (VALUES
    ('hodcse', 0, 0, 'a_prog 0 P1', 'version 1', 'a head saves a draft'),
    ('admin', 1, 2, 'a_prog 0 P1 Lab-1, a_calc 0 P2', 'version 2', 'an administrator changes it'),
    ('hodcse', 1, 0, 'a_prog 0 P1', 'P1805', 'an old copy is refused'),
    ('incharge', 2, 0, 'a_prog 0 P1', 'P1801', 'a Class In-Charge changes nothing'),
    ('teacher', 2, 0, 'a_prog 0 P1', 'P0002', 'for a teacher the section is not found'),
    ('hodmaths', 2, 0, 'a_calc 0 P1', 'P0002', 'nor for a head of another department'),
    ('hodcse', 2, -1, 'a_prog 0 P1', 'P1807', 'it does not start in the past'),
    ('hodcse', 2, 91, 'a_prog 0 P1', 'P1807', 'or after the term'),
    ('hodcse', 2, 0, 'b_prog 0 P1', 'P1804', 'a subject of another section is refused'),
    ('hodcse', 2, 0, 'a_prog 0 Tea', 'P1804', 'and a break'),
    ('hodcse', 2, 0, 'a_prog 0 P9', 'P1804', 'and an unknown period'),
    ('hodcse', 2, 0, 'a_prog 3 P1', 'P1804', 'and a day without classes'),
    ('hodcse', 2, 0, 'a_prog 0 P1, a_prog 0 P1', '23505', 'and the same class twice')) v(who, version, starts, week, outcome, why);
SELECT is(pg_temp.timetable('sec_a', 'draft') ->> 'starts_on', (current_date + 2)::text, 'the draft keeps its start');
SELECT is(jsonb_array_length(pg_temp.timetable('sec_a', 'draft') -> 'entries'), 2, 'and its classes');
SELECT is(pg_temp.sheet('incharge', 'sec_a') -> 'timetables', '[]', 'a Class In-Charge does not see a draft');
SELECT is(pg_temp.on_day('teacher', 7) || ', ' || pg_temp.on_day('asha', 7), 'nothing, nothing', 'nor does a teacher or a student');

-- Two subjects at once
SELECT is(pg_temp.save('hodcse', 'sec_a', 2, 0, 'a_prog 0 P1, a_calc 0 P1'), 'version 3', 'a draft may hold a clash');
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'section: PROG with CALC of Section A', 'which is named');
SELECT is(pg_temp.publish('hodcse', 'sec_a', 3), 'P1806', 'and stops publishing');
SELECT is(pg_temp.save('hodcse', 'sec_a', 3, 0, 'a_prog 0 P1 - group, a_calc 0 P1, a_elec 0 P2, a_calc 0 P2'), 'version 4', 'one group is not enough');
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'section: PROG with CALC of Section A; section: ELEC with CALC of Section A',
          'when the other is for the whole section, and an optional subject beside a required one clashes too');
SELECT is(pg_temp.save('hodcse', 'sec_a', 4, 0, 'a_prog 0 P1 - group, a_calc 0 P1 - group, a_elec 0 P2, a_calc 0 P2 - group'), 'version 5', 'a section split into groups');
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'none', 'has no clash');
SELECT pg_temp.teach('outsider', c, 0) FROM unnest(ARRAY['a_prog', 'a_calc']) c;
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'teacher: PROG with CALC of Section A (Outsider Test)', 'unless one teacher has both groups');
DELETE FROM teaching_assignments WHERE faculty_user_id = pg_temp.id('outsider');
-- Published curricula do not change, so the rule is stepped around to make Calculus optional.
ALTER TABLE curriculum_subjects DISABLE TRIGGER USER;
UPDATE curriculum_subjects SET is_required = false WHERE curriculum_subject_id = pg_temp.id('subject_calc');
SELECT is(pg_temp.save('hodcse', 'sec_a', 5, 0, 'a_elec 0 P2, a_calc 0 P2'), 'version 6', 'two optional subjects at once');
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'students: ELEC with CALC of Section A (1)', 'only warn of the students who take both');
SELECT is(pg_temp.timetable('sec_a', 'draft') #>> '{clashes,0,blocks}', 'false', 'and do not stop publishing');
UPDATE curriculum_subjects SET is_required = true WHERE curriculum_subject_id = pg_temp.id('subject_calc');
ALTER TABLE curriculum_subjects ENABLE TRIGGER USER;

-- Publishing
SELECT is(pg_temp.publish('hodcse', 'sec_b', 0), 'P0002', 'there must be a draft to publish');
SELECT is(pg_temp.save('hodcse', 'sec_b', 0, 0, ''), 'version 1', 'a draft may be empty');
SELECT is(pg_temp.publish('hodcse', 'sec_b', 1), 'P1808', 'but is not published empty');
SELECT is(pg_temp.save('hodcse', 'sec_b', 1, 0, 'b_prog 0 P1 Lab-1, b_prog 1 P1 Lab-1'), 'version 2', 'Section B is drafted');
SELECT is(pg_temp.publish(who, 'sec_b', version), outcome, why) FROM (VALUES
    ('hodmaths', 2, 'P0002', 'another department does not publish it'), ('hodcse', 1, 'P1805', 'an old copy is not published'),
    ('hodcse', 2, 'version 3', 'its head publishes it'), ('hodcse', 3, 'P0002', 'once')) v(who, version, outcome, why);

-- Another section: the same teacher, and the same room
SELECT is(pg_temp.save('hodcse', 'sec_a', 6, 0, 'a_prog 0 P1 Lab-2, a_calc 1 P1 lab-1'), 'version 7', 'Section A uses the same periods');
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'room: CALC with PROG of Section B (lab-1)', 'a room in use twice is a warning');
SELECT pg_temp.teach('teacher', 'b_prog', 0);
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'teacher: PROG with PROG of Section B (Teacher Test); room: CALC with PROG of Section B (lab-1)',
          'a teacher in two places is a clash');
SELECT is(pg_temp.publish('hodcse', 'sec_a', 7), 'P1806', 'and stops publishing');
SELECT is(pg_temp.save('hodcse', 'sec_a', 7, 0, 'a_prog 0 P1 LAB-1, a_calc 1 P2 lab-1'), 'version 8', 'the same subject in the same room');
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'none', 'is one combined class');
SELECT is(pg_temp.save('hodcse', 'sec_a', 8, 0, 'a_prog 0 P1, a_calc 1 P2'), 'version 9', 'without a room');
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'teacher: PROG with PROG of Section B (Teacher Test)', 'it is not');
UPDATE teaching_assignments SET planned_end_on = current_date - 1, starts_on = current_date - 9 WHERE academic_offering_id = pg_temp.id('b_prog');
SELECT is(pg_temp.clashes('sec_a', 'draft'), 'none', 'someone whose teaching has ended does not clash');
SELECT is(pg_temp.publish('hodcse', 'sec_a', 9), 'version 10', 'so Section A is published');
SELECT is(pg_temp.sections('admin'), 'Section A false 0 0, Section B false 0 0', 'both are listed as published from today');

-- A teacher assigned after publishing
SELECT pg_temp.teach('outsider', c, 5) FROM unnest(ARRAY['a_prog', 'b_prog']) c;
SELECT is(pg_temp.clashes('sec_a', 'current'), 'teacher: PROG with PROG of Section B (Outsider Test)', 'a published timetable is checked again');
SELECT is(pg_temp.timetable('sec_a', 'current') #>> '{clashes,0,first_day}', (current_date + 7)::text, 'from the first day both are taught');
SELECT is(pg_temp.sections('hodcse'), 'Section A false 1 0, Section B false 1 0', 'and the list counts it in both sections');
SELECT is(pg_temp.sheet('incharge', 'sec_a') #> '{timetables,0}' @> '{"status": "current", "clashes": []}', true, 'a Class In-Charge sees the timetable without its clashes');
DELETE FROM teaching_assignments WHERE faculty_user_id = pg_temp.id('outsider');

-- A later timetable
SELECT is(pg_temp.save('hodcse', 'sec_a', 10, 20, 'a_calc 0 P1'), 'version 11', 'a change is drafted from a later day');
SELECT is(pg_temp.publish('hodcse', 'sec_a', 11), 'version 12', 'and published');
SELECT is(pg_temp.timetable('sec_a', 'current') ->> 'ends_on', (current_date + 19)::text, 'the one in use ends the day before');
SELECT is(pg_temp.save('hodcse', 'sec_a', 12, 10, 'a_calc 0 P2'), 'version 13', 'a change from an earlier day');
SELECT is(pg_temp.publish('hodcse', 'sec_a', 13), 'version 14', 'is published');
SELECT is((SELECT string_agg(concat_ws(' ', t ->> 'status', (t ->> 'starts_on')::date - current_date, (t ->> 'ends_on')::date - current_date), ', ')
           FROM jsonb_array_elements(pg_temp.sheet('admin', 'sec_a') -> 'timetables') t), 'current 0 9, upcoming 10 90', 'and replaces the one that would have begun after it');
SELECT is(pg_temp.remove(who, 'sec_a', version, status), outcome, why) FROM (VALUES
    ('incharge', 14, 'upcoming', 'P1801', 'a Class In-Charge withdraws nothing'),
    ('hodcse', 13, 'upcoming', 'P1805', 'an old copy withdraws nothing'),
    ('hodcse', 14, 'current', 'P1809', 'a timetable in use is not withdrawn'),
    ('hodcse', 14, 'upcoming', 'version 15', 'one that has not begun is'),
    ('hodcse', 15, 'upcoming', 'P0002', 'once')) v(who, version, status, outcome, why);
SELECT is(pg_temp.timetable('sec_a', 'current') ->> 'ends_on', (current_date + 90)::text, 'and the one in use goes on');

-- When the section changes
SELECT throws_ok($$DELETE FROM academic_sections WHERE academic_section_id = pg_temp.id('sec_a')$$, '23503', NULL, 'a section with a timetable is not deleted');
UPDATE semesters SET end_date = current_date + 40 WHERE semester_id = pg_temp.id('term');
SELECT is(pg_temp.timetable('sec_a', 'current') ->> 'ends_on', (current_date + 40)::text, 'a timetable ends with its term, as it is dated now');
DELETE FROM student_offering_enrollments WHERE academic_offering_id = pg_temp.id('a_calc');
UPDATE academic_offerings SET is_active = false WHERE academic_offering_id = pg_temp.id('a_calc');
SELECT is(pg_temp.clashes('sec_a', 'current'), 'unavailable: CALC', 'a subject taken out of the section is pointed out');
UPDATE semesters SET end_date = current_date - 1 WHERE semester_id = pg_temp.id('term');
SELECT is(pg_temp.save('hodcse', 'sec_a', 15, 0, 'a_prog 0 P1') || ' ' || pg_temp.sections('hodcse'), 'P1807 none', 'a term that has ended takes no timetable');

SELECT is((SELECT string_agg(action || ' ' || n, ', ' ORDER BY action) FROM (
              SELECT replace(action, 'class.timetable.', '') AS action, count(*) AS n FROM admin_audit_log WHERE table_name = 'class_timetables' GROUP BY 1) q),
          'publish 4, remove 1, save 13', 'every change is logged, and nothing that was refused');
SELECT set_config('request.jwt.claims', '{"role":"authenticated"}', true);
SELECT is(concat_ws(' ', pg_temp.opens('admin'), pg_temp.sections('admin'), pg_temp.publish('admin', 'sec_a', 15)), '42501 42501 42501', 'only the backend may ask');
SELECT * FROM finish();
ROLLBACK;
