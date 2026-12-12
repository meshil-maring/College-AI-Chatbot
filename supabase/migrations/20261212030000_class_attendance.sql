-- Class attendance, part 1: the records, and who may add or correct them.
--
-- A session is one class held for a subject class on a date. It holds a mark for
-- each student. Marks belong to the student, not to their enrolment: a section
-- transfer deletes enrolments, and the classes already attended must stay.
--
-- Rules the owner chose on 2026-12-12:
--   * the subject teacher marks every class held; a day may have more than one;
--   * Present, Late and On duty count as attended, Absent does not;
--   * a teacher may add or correct for 7 days after the class, and then only a
--     Head of Department may; every change keeps who made it and the mark before;
--   * less than 75 percent in a subject is pointed out. It blocks nothing.
--
-- The attendance removed on 2026-10-23 is a different feature; nothing of it
-- returns here. These tables are closed to every API role. The functions in
-- 20261212040000 and 20261212050000 are the only way in.
BEGIN;

CREATE TABLE public.class_attendance_sessions (
    session_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id uuid NOT NULL REFERENCES public.institutions(institution_id),
    academic_offering_id uuid NOT NULL,
    held_on date NOT NULL,
    -- Orders the classes of one day. Two people saving the same class collide here.
    day_order integer NOT NULL CHECK (day_order > 0),
    -- Goes up with every change, so nobody saves over a correction they have not seen.
    version integer NOT NULL DEFAULT 1,
    marked_by uuid NOT NULL REFERENCES public.users(id),
    marked_at timestamptz NOT NULL DEFAULT now(),
    changed_by uuid REFERENCES public.users(id),
    changed_at timestamptz,
    removed_by uuid REFERENCES public.users(id),
    removed_at timestamptz,
    UNIQUE (session_id, institution_id),
    FOREIGN KEY (academic_offering_id, institution_id)
        REFERENCES public.academic_offerings(academic_offering_id, institution_id) ON DELETE RESTRICT,
    CONSTRAINT class_attendance_sessions_change_pair CHECK ((changed_at IS NULL) = (changed_by IS NULL)),
    CONSTRAINT class_attendance_sessions_removal_pair CHECK ((removed_at IS NULL) = (removed_by IS NULL))
);
-- A removed session is kept but no longer counts, so its place is free again.
CREATE UNIQUE INDEX class_attendance_sessions_one_per_place
    ON public.class_attendance_sessions (academic_offering_id, held_on, day_order) WHERE removed_at IS NULL;

CREATE TABLE public.class_attendance_marks (
    session_id uuid NOT NULL,
    student_id uuid NOT NULL REFERENCES public.students(student_id) ON DELETE RESTRICT,
    institution_id uuid NOT NULL,
    mark text NOT NULL CHECK (mark IN ('present', 'absent', 'late', 'on_duty')),
    PRIMARY KEY (session_id, student_id),
    FOREIGN KEY (session_id, institution_id)
        REFERENCES public.class_attendance_sessions(session_id, institution_id) ON DELETE RESTRICT
);
CREATE INDEX class_attendance_marks_student ON public.class_attendance_marks (student_id);

-- Corrections: who changed a student's mark, when, and what it was before.
CREATE TABLE public.class_attendance_changes (
    change_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL,
    student_id uuid NOT NULL REFERENCES public.students(student_id) ON DELETE RESTRICT,
    institution_id uuid NOT NULL,
    -- Empty means no mark: someone who joined after the class may have none.
    mark_before text CHECK (mark_before IN ('present', 'absent', 'late', 'on_duty')),
    mark_after text CHECK (mark_after IN ('present', 'absent', 'late', 'on_duty')),
    changed_by uuid NOT NULL REFERENCES public.users(id),
    changed_as text NOT NULL CHECK (changed_as IN ('teacher', 'head')),
    changed_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (session_id, institution_id)
        REFERENCES public.class_attendance_sessions(session_id, institution_id) ON DELETE RESTRICT,
    CONSTRAINT class_attendance_changes_differ CHECK (mark_before IS DISTINCT FROM mark_after)
);
CREATE INDEX class_attendance_changes_session ON public.class_attendance_changes (session_id);

ALTER TABLE public.class_attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_attendance_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_attendance_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.class_attendance_sessions, public.class_attendance_marks,
    public.class_attendance_changes FROM PUBLIC, anon, authenticated, service_role;

-- The two numbers above, in one place.
CREATE FUNCTION public.class_attendance_rules(OUT teacher_days integer, OUT minimum_percent integer)
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT 7, 75; $$;

CREATE FUNCTION public.class_attendance_attended(p_mark text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT p_mark IN ('present', 'late', 'on_duty');
$$;

-- Fewer than the minimum share of the classes held. Exactly the minimum is enough.
CREATE FUNCTION public.class_attendance_is_low(p_attended bigint, p_held bigint)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT p_held > 0 AND p_attended * 100 < p_held * (public.class_attendance_rules()).minimum_percent;
$$;

-- As whom a member of the class may add or correct a class held on this date.
-- Empty means they may not: a Class In-Charge only reads, and a teacher's days run out.
CREATE FUNCTION public.class_attendance_acting_as(p_is_teacher boolean, p_is_head boolean, p_held_on date)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT CASE
        WHEN p_is_teacher AND p_held_on >= public.department_head_today()
             - (public.class_attendance_rules()).teacher_days THEN 'teacher'
        WHEN p_is_head THEN 'head' END;
$$;

-- The caller's place in a subject class, and the dates they may add a class for.
-- It opens exactly for those who open the class in My Classes; for anyone else the
-- class is not found. Dates stay inside the term and never reach past today; both
-- are empty for someone who only reads.
CREATE FUNCTION public.class_attendance_access(p_actor uuid, p_tenant uuid, p_offering uuid,
    OUT academic_section_id uuid, OUT is_teacher boolean, OUT is_in_charge boolean, OUT is_head boolean,
    OUT today date, OUT term_starts_on date, OUT editable_from date, OUT editable_until date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_term_ends_on date;
BEGIN
    PERFORM public.my_class_actor(p_actor, p_tenant);
    SELECT a.academic_section_id, a.is_teacher, a.is_in_charge, a.is_head
    INTO academic_section_id, is_teacher, is_in_charge, is_head
    FROM public.my_class_offerings(p_actor, p_tenant, p_offering) a WHERE a.academic_offering_id = p_offering;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Class not found' USING ERRCODE = 'P0002';
    END IF;
    today := public.department_head_today();
    SELECT t.start_date, t.end_date INTO term_starts_on, v_term_ends_on
    FROM public.academic_sections s JOIN public.semesters t ON t.semester_id = s.semester_id
    WHERE s.academic_section_id = class_attendance_access.academic_section_id;
    IF is_head THEN
        editable_from := term_starts_on;
    ELSIF is_teacher THEN
        editable_from := GREATEST(term_starts_on, today - (public.class_attendance_rules()).teacher_days);
    END IF;
    editable_until := CASE WHEN editable_from IS NOT NULL THEN LEAST(v_term_ends_on, today) END;
    IF editable_from > editable_until THEN
        editable_from := NULL;
        editable_until := NULL;
    END IF;
END;
$$;

-- The students a class is marked for: registered in the subject and still here,
-- with the day they joined it.
CREATE FUNCTION public.class_attendance_roster(p_tenant uuid, p_offering uuid)
RETURNS TABLE (student_id uuid, joined_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT st.student_id, (e.enrolled_at AT TIME ZONE 'UTC')::date
    FROM public.student_offering_enrollments e
    JOIN public.student_semester_registrations reg ON reg.semester_registration_id = e.semester_registration_id
    JOIN public.students st ON st.student_id = reg.student_id AND st.institution_id = p_tenant
    WHERE e.institution_id = p_tenant AND e.academic_offering_id = p_offering
      AND reg.status = 'registered' AND st.status = 'active' AND st.is_active;
$$;

REVOKE ALL ON FUNCTION public.class_attendance_rules(), public.class_attendance_attended(text),
    public.class_attendance_is_low(bigint, bigint), public.class_attendance_acting_as(boolean, boolean, date),
    public.class_attendance_access(uuid, uuid, uuid), public.class_attendance_roster(uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
