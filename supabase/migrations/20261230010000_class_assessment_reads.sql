-- Class assessments, part 2: what a teacher, a Class In-Charge, a Head of Department
-- and a student read. 20261230000000_class_assessments.sql holds the rules. These
-- functions only read. Everyone's totals come from the same rows, so a student and
-- their teacher always see the same number.
--
-- Everyone who opens the class sees its drafts, named as such. Students never do.
BEGIN;

-- The assessments of a subject class, newest first, with their marks counted. The
-- average is of those who took part. A removed assessment is not here.
CREATE FUNCTION public.class_assessments_json(
    p_tenant uuid, p_offering uuid, p_is_teacher boolean, p_is_head boolean, p_assessment uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'assessment_id', a.assessment_id, 'name', a.name, 'kind', a.kind, 'held_on', a.held_on,
        'maximum', trim_scale(a.maximum), 'pass_mark', trim_scale(a.pass_mark), 'version', a.version,
        'created_by_name', public.teaching_person(a.created_by), 'created_at', a.created_at,
        'changed_by_name', public.teaching_person(a.changed_by), 'changed_at', a.changed_at,
        'published_by_name', public.teaching_person(a.published_by), 'published_at', a.published_at,
        'teacher_until', public.class_assessment_teacher_until(a.published_at),
        'can_change', public.class_assessment_acting_as(p_is_teacher, p_is_head, a.published_at) IS NOT NULL,
        'scored_count', c.scored, 'absent_count', c.absent, 'below_pass_count', c.below_pass,
        'missing_count', (
            SELECT count(*) FROM public.class_attendance_roster(p_tenant, p_offering) r
            WHERE r.joined_on <= a.held_on AND NOT EXISTS (
                SELECT 1 FROM public.class_assessment_marks m
                WHERE m.assessment_id = a.assessment_id AND m.student_id = r.student_id)),
        'average', trim_scale(c.average))
        ORDER BY a.held_on DESC, a.created_at DESC, a.assessment_id), '[]'::jsonb)
    FROM public.class_assessments a
    CROSS JOIN LATERAL (
        SELECT count(m.score) AS scored, count(*) FILTER (WHERE m.score IS NULL) AS absent,
               count(*) FILTER (WHERE COALESCE(m.score, 0) < a.pass_mark) AS below_pass,
               round(avg(m.score), 2) AS average
        FROM public.class_assessment_marks m WHERE m.assessment_id = a.assessment_id) c
    WHERE a.institution_id = p_tenant AND a.academic_offering_id = p_offering AND a.removed_at IS NULL
      AND (p_assessment IS NULL OR a.assessment_id = p_assessment);
$$;

-- Each published mark of a subject class, or of one student in every subject. An
-- assessment a student has no mark in does not count for them.
CREATE FUNCTION public.class_assessment_published(p_tenant uuid, p_offering uuid, p_student uuid)
RETURNS TABLE (academic_offering_id uuid, student_id uuid, score numeric, maximum numeric, pass_mark numeric,
    name text, kind text, held_on date, created_at timestamptz, published_at timestamptz, assessment_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT a.academic_offering_id, m.student_id, m.score, a.maximum, a.pass_mark,
           a.name, a.kind, a.held_on, a.created_at, a.published_at, a.assessment_id
    FROM public.class_assessments a
    JOIN public.class_assessment_marks m ON m.assessment_id = a.assessment_id
    WHERE a.institution_id = p_tenant AND a.published_at IS NOT NULL AND a.removed_at IS NULL
      AND (p_offering IS NULL OR a.academic_offering_id = p_offering)
      AND (p_student IS NULL OR m.student_id = p_student)
      AND (p_offering IS NOT NULL OR p_student IS NOT NULL);
$$;

-- A subject class: its assessments, and every student's total of the published ones.
CREATE FUNCTION public.read_class_assessments(p_actor uuid, p_tenant uuid, p_offering uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record;
BEGIN
    SELECT * INTO v_access FROM public.class_assessment_access(p_actor, p_tenant, p_offering);
    RETURN public.my_class_label(p_tenant, p_offering) || to_jsonb(v_access) || jsonb_build_object(
        'institution_id', p_tenant, 'teacher_days', public.class_assessment_rules(),
        'assessments', public.class_assessments_json(p_tenant, p_offering, v_access.is_teacher, v_access.is_head),
        'students', COALESCE((
            SELECT jsonb_agg(to_jsonb(st) - 'email' || jsonb_build_object('marked_count', COALESCE(t.marked, 0),
                    'total', COALESCE(t.total, 0), 'total_maximum', COALESCE(t.maximum, 0))
                ORDER BY st.is_registered DESC, st.register_number NULLS LAST, st.name, st.student_id)
            FROM public.my_class_students(p_tenant, v_access.academic_section_id, p_offering) st
            LEFT JOIN (
                SELECT p.student_id, count(*) AS marked, trim_scale(sum(COALESCE(p.score, 0))) AS total,
                       trim_scale(sum(p.maximum)) AS maximum
                FROM public.class_assessment_published(p_tenant, p_offering, NULL) p GROUP BY p.student_id
            ) t ON t.student_id = st.student_id), '[]'::jsonb));
END;
$$;

-- One assessment: every mark, the students who take the subject now but have none,
-- and the corrections made since it was published.
CREATE FUNCTION public.read_class_assessment(p_actor uuid, p_tenant uuid, p_offering uuid, p_assessment uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record; v_assessment jsonb;
BEGIN
    SELECT * INTO v_access FROM public.class_assessment_access(p_actor, p_tenant, p_offering);
    v_assessment := public.class_assessments_json(
        p_tenant, p_offering, v_access.is_teacher, v_access.is_head, p_assessment) -> 0;
    IF v_assessment IS NULL THEN
        RAISE EXCEPTION 'Assessment not found' USING ERRCODE = 'P0002';
    END IF;
    RETURN public.my_class_label(p_tenant, p_offering) || to_jsonb(v_access) || v_assessment || jsonb_build_object(
        'institution_id', p_tenant, 'teacher_days', public.class_assessment_rules(),
        'students', COALESCE((
            SELECT jsonb_agg(p.person || jsonb_build_object(
                    'mark', public.class_assessment_mark(m.student_id IS NOT NULL, m.score),
                    'is_below_pass', COALESCE(m.student_id IS NOT NULL
                        AND COALESCE(m.score, 0) < (v_assessment ->> 'pass_mark')::numeric, false),
                    'joined_on', r.joined_on, 'in_class', r.student_id IS NOT NULL)
                ORDER BY p.person ->> 'register_number' NULLS LAST, p.person ->> 'name', p.person ->> 'student_id')
            FROM (SELECT * FROM public.class_assessment_marks WHERE assessment_id = p_assessment) m
            FULL JOIN public.class_attendance_roster(p_tenant, p_offering) r ON r.student_id = m.student_id
            CROSS JOIN LATERAL public.class_attendance_student(COALESCE(m.student_id, r.student_id)) p(person)
        ), '[]'::jsonb),
        'changes', COALESCE((
            SELECT jsonb_agg(p.person || jsonb_build_object('change_id', c.change_id, 'changed_at', c.changed_at,
                    'changed_by_name', public.teaching_person(c.changed_by), 'changed_as', c.changed_as,
                    'mark_before', c.mark_before, 'mark_after', c.mark_after)
                ORDER BY c.changed_at DESC, p.person ->> 'register_number' NULLS LAST, c.change_id)
            FROM public.class_assessment_changes c
            CROSS JOIN LATERAL public.class_attendance_student(c.student_id) p(person)
            WHERE c.assessment_id = p_assessment), '[]'::jsonb));
END;
$$;

-- A student's own published marks in the subjects they take, and in any they were
-- marked in before moving section, the newest term first. It carries nothing about
-- the rest of the class: no average, no count and no place.
CREATE FUNCTION public.read_my_marks(p_actor uuid, p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_student uuid := public.assert_semester_registration_student(p_actor, p_tenant, 'read');
BEGIN
    RETURN jsonb_build_object('institution_id', p_tenant, 'teacher_days', public.class_assessment_rules(), 'subjects', COALESCE((
        WITH taken AS (
            SELECT e.academic_offering_id FROM public.student_offering_enrollments e
            JOIN public.student_semester_registrations reg ON reg.semester_registration_id = e.semester_registration_id
            WHERE reg.student_id = v_student AND reg.institution_id = p_tenant AND reg.status = 'registered'
        ), marked AS (
            SELECT p.academic_offering_id, trim_scale(sum(COALESCE(p.score, 0))) AS total,
                   trim_scale(sum(p.maximum)) AS maximum,
                   jsonb_agg(jsonb_build_object('assessment_id', p.assessment_id, 'name', p.name, 'kind', p.kind,
                       'held_on', p.held_on, 'published_at', p.published_at,
                       'maximum', trim_scale(p.maximum), 'pass_mark', trim_scale(p.pass_mark),
                       'mark', public.class_assessment_mark(true, p.score),
                       'is_below_pass', COALESCE(COALESCE(p.score, 0) < p.pass_mark, false))
                       ORDER BY p.held_on DESC, p.created_at DESC, p.assessment_id) AS assessments
            FROM public.class_assessment_published(p_tenant, NULL, v_student) p GROUP BY p.academic_offering_id
        ), subjects AS (
            SELECT o.academic_offering_id, public.my_class_section_label(o.academic_section_id) - 'class_in_charge_name'
                || jsonb_build_object('academic_offering_id', o.academic_offering_id,
                    'subject_code', cs.subject_code, 'subject_name', cs.subject_name,
                    'is_enrolled', t.academic_offering_id IS NOT NULL, 'total', COALESCE(m.total, 0),
                    'total_maximum', COALESCE(m.maximum, 0), 'assessments', COALESCE(m.assessments, '[]'::jsonb)) AS subject
            FROM taken t FULL JOIN marked m ON m.academic_offering_id = t.academic_offering_id
            JOIN public.academic_offerings o ON o.academic_offering_id = COALESCE(t.academic_offering_id, m.academic_offering_id)
            JOIN public.curriculum_subjects cs ON cs.curriculum_subject_id = o.curriculum_subject_id
        )
        SELECT jsonb_agg(s.subject ORDER BY s.subject ->> 'term_starts_on' DESC,
            (s.subject ->> 'is_enrolled')::boolean DESC, s.subject ->> 'subject_code', s.academic_offering_id)
        FROM subjects s), '[]'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION public.class_assessments_json(uuid, uuid, boolean, boolean, uuid),
    public.class_assessment_published(uuid, uuid, uuid), public.read_class_assessments(uuid, uuid, uuid),
    public.read_class_assessment(uuid, uuid, uuid, uuid), public.read_my_marks(uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.read_class_assessments(uuid, uuid, uuid),
    public.read_class_assessment(uuid, uuid, uuid, uuid), public.read_my_marks(uuid, uuid)
    TO service_role;

COMMIT;
