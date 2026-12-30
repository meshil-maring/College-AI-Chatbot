-- Class assessments, part 1: the records, and who may add or correct marks.
--
-- An assessment is a test, an assignment or a practical of one subject class, with
-- a maximum and a mark for each student. Marks belong to the student, not to their
-- enrolment: a section transfer deletes enrolments, and earned marks must stay.
--
-- Rules the owner chose on 2026-12-30:
--   * the subject teacher adds the assessments of their own class. Final results,
--     grades and grade points are not kept here;
--   * students see marks only after the teacher publishes them;
--   * a teacher may correct for 7 days after publishing, and then only a Head of
--     Department may; every change keeps who made it and the mark before;
--   * an absent student is shown as absent and counts as 0 in the total, which is a
--     plain sum. A pass mark is optional: it points out, and blocks nothing;
--   * the class average is for the staff of the class, never for students.
--
-- The results and tests removed on 2026-10-23 are a different feature; nothing of
-- them returns here. These tables are closed to every API role. The functions in
-- 20261230010000 and 20261230020000 are the only way in.
BEGIN;

CREATE TABLE public.class_assessments (
    assessment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id uuid NOT NULL REFERENCES public.institutions(institution_id),
    academic_offering_id uuid NOT NULL,
    name text NOT NULL CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 120),
    kind text NOT NULL CHECK (kind IN ('test', 'assignment', 'practical')),
    held_on date NOT NULL,
    maximum numeric(6,2) NOT NULL CHECK (maximum > 0 AND maximum <= 1000),
    pass_mark numeric(6,2) CHECK (pass_mark > 0 AND pass_mark <= maximum),
    -- Goes up with every change, so nobody saves over marks they have not seen.
    version integer NOT NULL DEFAULT 1,
    created_by uuid NOT NULL REFERENCES public.users(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    changed_by uuid REFERENCES public.users(id),
    changed_at timestamptz,
    published_by uuid REFERENCES public.users(id),
    published_at timestamptz,
    removed_by uuid REFERENCES public.users(id),
    removed_at timestamptz,
    UNIQUE (assessment_id, institution_id),
    FOREIGN KEY (academic_offering_id, institution_id)
        REFERENCES public.academic_offerings(academic_offering_id, institution_id) ON DELETE RESTRICT,
    CONSTRAINT class_assessments_change_pair CHECK ((changed_at IS NULL) = (changed_by IS NULL)),
    CONSTRAINT class_assessments_publish_pair CHECK ((published_at IS NULL) = (published_by IS NULL)),
    CONSTRAINT class_assessments_removal_pair CHECK ((removed_at IS NULL) = (removed_by IS NULL))
);
-- Two assessments of a class cannot be told apart by one name, and the same one is
-- not saved twice. A removed one is kept, and its name is free again.
CREATE UNIQUE INDEX class_assessments_one_name
    ON public.class_assessments (academic_offering_id, lower(name)) WHERE removed_at IS NULL;

CREATE TABLE public.class_assessment_marks (
    assessment_id uuid NOT NULL,
    student_id uuid NOT NULL REFERENCES public.students(student_id) ON DELETE RESTRICT,
    institution_id uuid NOT NULL,
    -- Empty means absent. A student without a row has no mark yet.
    score numeric(6,2) CHECK (score >= 0),
    PRIMARY KEY (assessment_id, student_id),
    FOREIGN KEY (assessment_id, institution_id)
        REFERENCES public.class_assessments(assessment_id, institution_id) ON DELETE RESTRICT
);
CREATE INDEX class_assessment_marks_student ON public.class_assessment_marks (student_id);

-- Corrections of published marks: who changed one, when, and what it was before. A
-- mark is a number or "absent"; empty means the student had none.
CREATE TABLE public.class_assessment_changes (
    change_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id uuid NOT NULL,
    student_id uuid NOT NULL REFERENCES public.students(student_id) ON DELETE RESTRICT,
    institution_id uuid NOT NULL,
    mark_before jsonb CHECK (mark_before = '"absent"' OR jsonb_typeof(mark_before) = 'number'),
    mark_after jsonb CHECK (mark_after = '"absent"' OR jsonb_typeof(mark_after) = 'number'),
    changed_by uuid NOT NULL REFERENCES public.users(id),
    changed_as text NOT NULL CHECK (changed_as IN ('teacher', 'head')),
    changed_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (assessment_id, institution_id)
        REFERENCES public.class_assessments(assessment_id, institution_id) ON DELETE RESTRICT,
    CONSTRAINT class_assessment_changes_differ CHECK (mark_before IS DISTINCT FROM mark_after)
);
CREATE INDEX class_assessment_changes_assessment ON public.class_assessment_changes (assessment_id);

ALTER TABLE public.class_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_assessment_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_assessment_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.class_assessments, public.class_assessment_marks,
    public.class_assessment_changes FROM PUBLIC, anon, authenticated, service_role;

-- The number above, in one place.
CREATE FUNCTION public.class_assessment_rules(OUT teacher_days integer)
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT 7; $$;

-- The last day a teacher may correct marks published at this time.
CREATE FUNCTION public.class_assessment_teacher_until(p_published_at timestamptz)
RETURNS date LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT (p_published_at AT TIME ZONE 'UTC')::date + public.class_assessment_rules();
$$;

-- As whom a member of the class may change an assessment. Empty means they may not:
-- a draft is the teacher's own, a Class In-Charge only reads, and a teacher's days
-- run out.
CREATE FUNCTION public.class_assessment_acting_as(p_is_teacher boolean, p_is_head boolean, p_published_at timestamptz)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT CASE
        WHEN p_is_teacher AND (p_published_at IS NULL
             OR public.department_head_today() <= public.class_assessment_teacher_until(p_published_at)) THEN 'teacher'
        WHEN p_is_head AND p_published_at IS NOT NULL THEN 'head' END;
$$;

-- A mark as it is sent and kept in the history: a number, "absent", or empty.
CREATE FUNCTION public.class_assessment_mark(p_has_mark boolean, p_score numeric)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT CASE WHEN p_has_mark THEN COALESCE(to_jsonb(trim_scale(p_score)), '"absent"'::jsonb) END;
$$;

-- The caller's place in a subject class and the days its assessments may have. It
-- opens for exactly those who open the class in My Classes and in its attendance.
CREATE FUNCTION public.class_assessment_access(p_actor uuid, p_tenant uuid, p_offering uuid,
    OUT academic_section_id uuid, OUT is_teacher boolean, OUT is_in_charge boolean, OUT is_head boolean,
    OUT today date, OUT held_from date, OUT held_until date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    SELECT a.academic_section_id, a.is_teacher, a.is_in_charge, a.is_head, a.today, a.term_starts_on
    INTO academic_section_id, is_teacher, is_in_charge, is_head, today, held_from
    FROM public.class_attendance_access(p_actor, p_tenant, p_offering) a;
    SELECT LEAST(t.end_date, class_assessment_access.today) INTO held_until
    FROM public.academic_sections s JOIN public.semesters t ON t.semester_id = s.semester_id
    WHERE s.academic_section_id = class_assessment_access.academic_section_id;
END;
$$;

REVOKE ALL ON FUNCTION public.class_assessment_rules(), public.class_assessment_teacher_until(timestamptz),
    public.class_assessment_acting_as(boolean, boolean, timestamptz),
    public.class_assessment_mark(boolean, numeric), public.class_assessment_access(uuid, uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
