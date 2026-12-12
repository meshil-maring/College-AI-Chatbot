-- My Classes, part 2: the class and student lists. 20261212000000_my_class_access.sql
-- decides who may open them; a class the caller may not open is reported as not
-- found. These functions only read.
--
-- Class lists carry what a teacher needs: name, register number, university roll
-- number and email.
--
-- Students enrol in subjects when they complete semester registration, and a
-- section transfer removes those enrolments until they register again. A placed
-- student who has not registered is therefore listed as such, not left out.
BEGIN;

-- Students of a section, or of one subject class in it. The same rows back the
-- lists and the counts. A registered student who has since left stays listed
-- with their status; someone who left before registering is not listed.
CREATE FUNCTION public.my_class_students(p_tenant uuid, p_section uuid, p_offering uuid DEFAULT NULL)
RETURNS TABLE (student_id uuid, name text, register_number text, university_roll_number text,
    email text, student_status text, is_registered boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT st.student_id,
           COALESCE(NULLIF(btrim(concat_ws(' ', u.first_name, u.last_name)), ''), 'Unknown student'),
           st.register_number, st.university_roll_number, COALESCE(st.email, u.email),
           CASE WHEN st.status = 'active' AND NOT st.is_active THEN 'inactive' ELSE st.status END,
           reg.status = 'registered'
    FROM public.student_semester_registrations reg
    JOIN public.students st ON st.student_id = reg.student_id AND st.institution_id = reg.institution_id
    JOIN public.users u ON u.id = st.user_id
    WHERE reg.institution_id = p_tenant AND reg.academic_section_id = p_section
      AND CASE reg.status
          WHEN 'registered' THEN p_offering IS NULL OR EXISTS (
              SELECT 1 FROM public.student_offering_enrollments e
              WHERE e.semester_registration_id = reg.semester_registration_id
                AND e.academic_offering_id = p_offering)
          ELSE st.status = 'active' AND st.is_active END;
$$;

CREATE FUNCTION public.my_class_student_list(p_tenant uuid, p_section uuid, p_offering uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT COALESCE(jsonb_agg(to_jsonb(st)
        ORDER BY st.is_registered DESC, st.register_number NULLS LAST, st.name, st.student_id), '[]'::jsonb)
    FROM public.my_class_students(p_tenant, p_section, p_offering) st;
$$;

-- How many students the class has now: someone who has left is listed, not counted.
CREATE FUNCTION public.my_class_counts(p_tenant uuid, p_section uuid, p_offering uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT jsonb_build_object(
        'registered_count', count(*) FILTER (WHERE st.is_registered AND st.student_status = 'active'),
        'not_registered_count', count(*) FILTER (WHERE NOT st.is_registered))
    FROM public.my_class_students(p_tenant, p_section, p_offering) st;
$$;

-- A section's batch, program, semester, dated term and current Class In-Charge.
CREATE FUNCTION public.my_class_section_label(p_section uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT jsonb_build_object(
        'academic_section_id', s.academic_section_id, 'section_name', s.name, 'batch_name', b.name,
        'program_name', p.name, 'semester_name', ps.name, 'term_name', t.name,
        'academic_year_name', y.name, 'term_starts_on', t.start_date, 'term_ends_on', t.end_date,
        'period', CASE WHEN t.end_date < public.department_head_today() THEN 'earlier'
                       WHEN t.start_date > public.department_head_today() THEN 'upcoming'
                       ELSE 'current' END,
        'class_in_charge_name', (
            SELECT public.teaching_person(m.faculty_user_id) FROM public.member_responsibilities m
            WHERE m.academic_section_id = s.academic_section_id AND m.responsibility = 'class_in_charge'
              AND public.department_head_in_effect(m.ended_at, m.planned_end_on)))
    FROM public.academic_sections s
    JOIN public.admission_cohorts b ON b.admission_cohort_id = s.admission_cohort_id
    JOIN public.programs p ON p.program_id = b.program_id
    JOIN public.program_semesters ps ON ps.program_semester_id = s.program_semester_id
    JOIN public.semesters t ON t.semester_id = s.semester_id
    JOIN public.academic_years y ON y.academic_year_id = t.academic_year_id
    WHERE s.academic_section_id = p_section;
$$;

-- A subject class: its section, subject, current teachers and student counts.
CREATE FUNCTION public.my_class_label(p_tenant uuid, p_offering uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT public.my_class_section_label(o.academic_section_id)
        || public.my_class_counts(p_tenant, o.academic_section_id, o.academic_offering_id)
        || jsonb_build_object('academic_offering_id', o.academic_offering_id,
            'subject_code', cs.subject_code, 'subject_name', cs.subject_name, 'is_required', cs.is_required,
            'teacher_names', COALESCE((
                SELECT jsonb_agg(n.name ORDER BY n.name) FROM (
                    SELECT public.teaching_person(t.faculty_user_id) AS name FROM public.teaching_assignments t
                    WHERE t.academic_offering_id = o.academic_offering_id
                      AND public.teaching_in_effect(t.status, t.starts_on, t.planned_end_on)) n), '[]'::jsonb))
    FROM public.academic_offerings o
    JOIN public.curriculum_subjects cs ON cs.curriculum_subject_id = o.curriculum_subject_id
    WHERE o.academic_offering_id = p_offering AND o.institution_id = p_tenant;
$$;

-- Labels sort by term, batch, section and then subject.
CREATE FUNCTION public.my_class_sort(p_label jsonb)
RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT ARRAY[p_label ->> 'term_starts_on', p_label ->> 'batch_name',
                 p_label ->> 'section_name', p_label ->> 'subject_code'];
$$;

-- Everything the Faculty member teaches or looks after. Teaching that waits for
-- approval or starts later is listed; can_open says whether it opens now.
CREATE FUNCTION public.read_my_classes(p_actor uuid, p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_teaching jsonb; v_sections jsonb; v_department jsonb;
BEGIN
    PERFORM public.my_class_actor(p_actor, p_tenant);
    SELECT jsonb_agg(c.label ORDER BY public.my_class_sort(c.label)) INTO v_teaching FROM (
        SELECT public.my_class_label(p_tenant, t.academic_offering_id) || jsonb_build_object(
            'status', CASE WHEN t.status = 'pending' THEN 'pending'
                           WHEN t.starts_on > public.department_head_today() THEN 'upcoming' ELSE 'active' END,
            'starts_on', t.starts_on, 'planned_end_on', t.planned_end_on,
            'can_open', a.academic_offering_id IS NOT NULL) AS label
        FROM public.teaching_assignments t
        JOIN public.academic_offerings o ON o.academic_offering_id = t.academic_offering_id AND o.is_active
        LEFT JOIN public.my_class_offerings(p_actor, p_tenant) a ON a.academic_offering_id = t.academic_offering_id
        WHERE t.institution_id = p_tenant AND t.faculty_user_id = p_actor AND t.status IN ('pending', 'active')
          AND public.department_head_in_effect(NULL, t.planned_end_on)) c;
    SELECT jsonb_agg(c.label ORDER BY public.my_class_sort(c.label)) INTO v_sections FROM (
        SELECT public.my_class_section_label(a.academic_section_id)
            || public.my_class_counts(p_tenant, a.academic_section_id)
            || jsonb_build_object('is_in_charge', a.is_in_charge, 'is_head', a.is_head) AS label
        FROM public.my_class_sections(p_actor, p_tenant) a) c;
    -- A Head's subjects taught in sections they cannot open as a whole.
    SELECT jsonb_agg(c.label ORDER BY public.my_class_sort(c.label)) INTO v_department FROM (
        SELECT public.my_class_label(p_tenant, a.academic_offering_id) AS label
        FROM public.my_class_offerings(p_actor, p_tenant) a
        LEFT JOIN public.my_class_sections(p_actor, p_tenant) s ON s.academic_section_id = a.academic_section_id
        WHERE a.is_head AND s.academic_section_id IS NULL) c;
    RETURN jsonb_build_object('institution_id', p_tenant, 'teaching', COALESCE(v_teaching, '[]'::jsonb),
        'sections', COALESCE(v_sections, '[]'::jsonb), 'department_classes', COALESCE(v_department, '[]'::jsonb));
END;
$$;

-- One subject class with its students.
CREATE FUNCTION public.read_my_class(p_actor uuid, p_tenant uuid, p_offering uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record;
BEGIN
    PERFORM public.my_class_actor(p_actor, p_tenant);
    SELECT a.* INTO v_access FROM public.my_class_offerings(p_actor, p_tenant, p_offering) a
    WHERE a.academic_offering_id = p_offering;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Class not found' USING ERRCODE = 'P0002';
    END IF;
    RETURN public.my_class_label(p_tenant, p_offering) || jsonb_build_object('institution_id', p_tenant,
        'is_teacher', v_access.is_teacher, 'is_in_charge', v_access.is_in_charge, 'is_head', v_access.is_head,
        'can_open_section', EXISTS (
            SELECT 1 FROM public.my_class_sections(p_actor, p_tenant, v_access.academic_section_id)),
        'students', public.my_class_student_list(p_tenant, v_access.academic_section_id, p_offering));
END;
$$;

-- One section with its subject classes and all its students.
CREATE FUNCTION public.read_my_class_section(p_actor uuid, p_tenant uuid, p_section uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record;
BEGIN
    PERFORM public.my_class_actor(p_actor, p_tenant);
    SELECT a.* INTO v_access FROM public.my_class_sections(p_actor, p_tenant, p_section) a
    WHERE a.academic_section_id = p_section;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Section not found' USING ERRCODE = 'P0002';
    END IF;
    RETURN public.my_class_section_label(p_section) || public.my_class_counts(p_tenant, p_section)
        || jsonb_build_object('institution_id', p_tenant,
            'is_in_charge', v_access.is_in_charge, 'is_head', v_access.is_head,
            'classes', COALESCE((
                SELECT jsonb_agg(c.label ORDER BY public.my_class_sort(c.label)) FROM (
                    SELECT public.my_class_label(p_tenant, o.academic_offering_id) AS label
                    FROM public.academic_offerings o
                    WHERE o.academic_section_id = p_section AND o.institution_id = p_tenant AND o.is_active) c
            ), '[]'::jsonb),
            'students', public.my_class_student_list(p_tenant, p_section));
END;
$$;

REVOKE ALL ON FUNCTION public.my_class_students(uuid, uuid, uuid),
    public.my_class_student_list(uuid, uuid, uuid), public.my_class_counts(uuid, uuid, uuid),
    public.my_class_section_label(uuid), public.my_class_label(uuid, uuid), public.my_class_sort(jsonb),
    public.read_my_classes(uuid, uuid), public.read_my_class(uuid, uuid, uuid),
    public.read_my_class_section(uuid, uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.read_my_classes(uuid, uuid), public.read_my_class(uuid, uuid, uuid),
    public.read_my_class_section(uuid, uuid, uuid)
    TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
