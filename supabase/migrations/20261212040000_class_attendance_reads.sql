-- Class attendance, part 2: what a teacher, a Class In-Charge, a Head of Department
-- and a student read. 20261212030000_class_attendance.sql holds the rules. These
-- functions only read. Everyone's counts come from the same rows, so a student and
-- their teacher always see the same number.
BEGIN;

-- The classes held for a subject class, and each one's place among that day's classes.
CREATE FUNCTION public.class_attendance_held(p_tenant uuid, p_offering uuid)
RETURNS TABLE (session_id uuid, held_on date, class_number bigint, classes_that_day bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT s.session_id, s.held_on,
           row_number() OVER (PARTITION BY s.held_on ORDER BY s.day_order),
           count(*) OVER (PARTITION BY s.held_on)
    FROM public.class_attendance_sessions s
    WHERE s.institution_id = p_tenant AND s.academic_offering_id = p_offering AND s.removed_at IS NULL;
$$;

-- Those classes, newest first, with their marks counted. A removed class is not here.
CREATE FUNCTION public.class_attendance_sessions_json(
    p_tenant uuid, p_offering uuid, p_is_teacher boolean, p_is_head boolean, p_session uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT COALESCE(jsonb_agg(to_jsonb(h) || jsonb_build_object(
        'version', s.version, 'counts', to_jsonb(c),
        'marked_by_name', public.teaching_person(s.marked_by), 'marked_at', s.marked_at,
        'changed_by_name', public.teaching_person(s.changed_by), 'changed_at', s.changed_at,
        'can_change', public.class_attendance_acting_as(p_is_teacher, p_is_head, h.held_on) IS NOT NULL)
        ORDER BY h.held_on DESC, h.class_number DESC), '[]'::jsonb)
    FROM public.class_attendance_held(p_tenant, p_offering) h
    JOIN public.class_attendance_sessions s ON s.session_id = h.session_id
    CROSS JOIN LATERAL (
        SELECT count(*) FILTER (WHERE m.mark = 'present') AS present,
               count(*) FILTER (WHERE m.mark = 'absent') AS absent,
               count(*) FILTER (WHERE m.mark = 'late') AS late,
               count(*) FILTER (WHERE m.mark = 'on_duty') AS on_duty
        FROM public.class_attendance_marks m WHERE m.session_id = h.session_id) c
    WHERE p_session IS NULL OR h.session_id = p_session;
$$;

-- A student as the class lists name them.
CREATE FUNCTION public.class_attendance_student(p_student uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT jsonb_build_object('student_id', st.student_id,
        'name', COALESCE(NULLIF(btrim(concat_ws(' ', u.first_name, u.last_name)), ''), 'Unknown student'),
        'register_number', st.register_number, 'university_roll_number', st.university_roll_number)
    FROM public.students st JOIN public.users u ON u.id = st.user_id WHERE st.student_id = p_student;
$$;

-- A subject class: the classes held and every student's share of them.
CREATE FUNCTION public.read_class_attendance(p_actor uuid, p_tenant uuid, p_offering uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record;
BEGIN
    SELECT a.*, r.* INTO v_access
    FROM public.class_attendance_access(p_actor, p_tenant, p_offering) a CROSS JOIN public.class_attendance_rules() r;
    RETURN public.my_class_label(p_tenant, p_offering) || to_jsonb(v_access) || jsonb_build_object(
        'institution_id', p_tenant,
        'sessions', public.class_attendance_sessions_json(p_tenant, p_offering, v_access.is_teacher, v_access.is_head),
        'students', COALESCE((
            SELECT jsonb_agg(to_jsonb(st) - 'email' || jsonb_build_object('joined_on', r.joined_on,
                    'held_count', COALESCE(t.held, 0), 'attended_count', COALESCE(t.attended, 0),
                    -- Someone who has left is listed, not pointed out.
                    'is_low', st.student_status = 'active'
                        AND public.class_attendance_is_low(COALESCE(t.attended, 0), COALESCE(t.held, 0)))
                ORDER BY st.is_registered DESC, st.register_number NULLS LAST, st.name, st.student_id)
            FROM public.my_class_students(p_tenant, v_access.academic_section_id, p_offering) st
            LEFT JOIN public.class_attendance_roster(p_tenant, p_offering) r ON r.student_id = st.student_id
            LEFT JOIN (
                SELECT m.student_id, count(*) AS held,
                       count(*) FILTER (WHERE public.class_attendance_attended(m.mark)) AS attended
                FROM public.class_attendance_held(p_tenant, p_offering) h
                JOIN public.class_attendance_marks m ON m.session_id = h.session_id GROUP BY m.student_id
            ) t ON t.student_id = st.student_id), '[]'::jsonb));
END;
$$;

-- One class held: every mark, the students who take the subject now but have none,
-- and the corrections made since.
CREATE FUNCTION public.read_class_attendance_session(p_actor uuid, p_tenant uuid, p_offering uuid, p_session uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record; v_session jsonb;
BEGIN
    SELECT a.*, r.* INTO v_access
    FROM public.class_attendance_access(p_actor, p_tenant, p_offering) a CROSS JOIN public.class_attendance_rules() r;
    v_session := public.class_attendance_sessions_json(
        p_tenant, p_offering, v_access.is_teacher, v_access.is_head, p_session) -> 0;
    IF v_session IS NULL THEN
        RAISE EXCEPTION 'Class not found' USING ERRCODE = 'P0002';
    END IF;
    RETURN public.my_class_label(p_tenant, p_offering) || to_jsonb(v_access) || v_session || jsonb_build_object(
        'institution_id', p_tenant,
        'students', COALESCE((
            SELECT jsonb_agg(p.person || jsonb_build_object('mark', m.mark, 'joined_on', r.joined_on,
                    'in_class', r.student_id IS NOT NULL)
                ORDER BY p.person ->> 'register_number' NULLS LAST, p.person ->> 'name', p.person ->> 'student_id')
            FROM (SELECT * FROM public.class_attendance_marks WHERE session_id = p_session) m
            FULL JOIN public.class_attendance_roster(p_tenant, p_offering) r ON r.student_id = m.student_id
            CROSS JOIN LATERAL public.class_attendance_student(COALESCE(m.student_id, r.student_id)) p(person)
        ), '[]'::jsonb),
        'changes', COALESCE((
            SELECT jsonb_agg(p.person || jsonb_build_object('change_id', c.change_id, 'changed_at', c.changed_at,
                    'changed_by_name', public.teaching_person(c.changed_by), 'changed_as', c.changed_as,
                    'mark_before', c.mark_before, 'mark_after', c.mark_after)
                ORDER BY c.changed_at DESC, p.person ->> 'register_number' NULLS LAST, c.change_id)
            FROM public.class_attendance_changes c
            CROSS JOIN LATERAL public.class_attendance_student(c.student_id) p(person)
            WHERE c.session_id = p_session), '[]'::jsonb));
END;
$$;

-- The subjects a student takes, and any they were marked in before moving section,
-- with their own classes counted.
CREATE FUNCTION public.class_attendance_subjects(p_tenant uuid, p_student uuid)
RETURNS TABLE (academic_offering_id uuid, subject jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    WITH taken AS (
        SELECT e.academic_offering_id FROM public.student_offering_enrollments e
        JOIN public.student_semester_registrations reg ON reg.semester_registration_id = e.semester_registration_id
        WHERE reg.student_id = p_student AND reg.institution_id = p_tenant AND reg.status = 'registered'
    ), marked AS (
        SELECT s.academic_offering_id, count(*) AS held,
               count(*) FILTER (WHERE public.class_attendance_attended(m.mark)) AS attended
        FROM public.class_attendance_marks m
        JOIN public.class_attendance_sessions s ON s.session_id = m.session_id
        WHERE m.student_id = p_student AND s.institution_id = p_tenant AND s.removed_at IS NULL
        GROUP BY s.academic_offering_id
    )
    SELECT o.academic_offering_id,
           public.my_class_section_label(o.academic_section_id) - 'class_in_charge_name' || jsonb_build_object(
               'academic_offering_id', o.academic_offering_id, 'subject_code', cs.subject_code,
               'subject_name', cs.subject_name, 'is_enrolled', t.academic_offering_id IS NOT NULL,
               'held_count', COALESCE(m.held, 0), 'attended_count', COALESCE(m.attended, 0),
               -- A subject they have left is listed, not pointed out.
               'is_low', t.academic_offering_id IS NOT NULL
                   AND public.class_attendance_is_low(COALESCE(m.attended, 0), COALESCE(m.held, 0)))
    FROM taken t FULL JOIN marked m ON m.academic_offering_id = t.academic_offering_id
    JOIN public.academic_offerings o ON o.academic_offering_id = COALESCE(t.academic_offering_id, m.academic_offering_id)
    JOIN public.curriculum_subjects cs ON cs.curriculum_subject_id = o.curriculum_subject_id;
$$;

-- A student's own attendance in every subject, the newest term first.
CREATE FUNCTION public.read_my_attendance(p_actor uuid, p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_student uuid := public.assert_semester_registration_student(p_actor, p_tenant, 'read');
BEGIN
    RETURN to_jsonb(public.class_attendance_rules()) || jsonb_build_object('institution_id', p_tenant,
        'subjects', COALESCE((
            SELECT jsonb_agg(s.subject ORDER BY s.subject ->> 'term_starts_on' DESC,
                (s.subject ->> 'is_enrolled')::boolean DESC, s.subject ->> 'subject_code', s.academic_offering_id)
            FROM public.class_attendance_subjects(p_tenant, v_student) s), '[]'::jsonb));
END;
$$;

-- A student's own marks in one subject, the newest class first.
CREATE FUNCTION public.read_my_subject_attendance(p_actor uuid, p_tenant uuid, p_offering uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_student uuid := public.assert_semester_registration_student(p_actor, p_tenant, 'read'); v_subject jsonb;
BEGIN
    SELECT s.subject INTO v_subject FROM public.class_attendance_subjects(p_tenant, v_student) s
    WHERE s.academic_offering_id = p_offering;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Subject not found' USING ERRCODE = 'P0002';
    END IF;
    RETURN v_subject || to_jsonb(public.class_attendance_rules()) || jsonb_build_object('institution_id', p_tenant,
        'classes', COALESCE((
            SELECT jsonb_agg(to_jsonb(h) || jsonb_build_object('mark', m.mark)
                ORDER BY h.held_on DESC, h.class_number DESC)
            FROM public.class_attendance_held(p_tenant, p_offering) h
            JOIN public.class_attendance_marks m ON m.session_id = h.session_id AND m.student_id = v_student
        ), '[]'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION public.class_attendance_held(uuid, uuid), public.class_attendance_student(uuid),
    public.class_attendance_sessions_json(uuid, uuid, boolean, boolean, uuid),
    public.class_attendance_subjects(uuid, uuid), public.read_class_attendance(uuid, uuid, uuid),
    public.read_class_attendance_session(uuid, uuid, uuid, uuid), public.read_my_attendance(uuid, uuid),
    public.read_my_subject_attendance(uuid, uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.read_class_attendance(uuid, uuid, uuid),
    public.read_class_attendance_session(uuid, uuid, uuid, uuid), public.read_my_attendance(uuid, uuid),
    public.read_my_subject_attendance(uuid, uuid, uuid)
    TO service_role;

COMMIT;
