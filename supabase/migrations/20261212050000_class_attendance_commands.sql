-- Class attendance, part 3: adding, correcting and removing a class. Every command
-- checks again who is asking and for which day, and is written to the audit log.
-- 20261212030000_class_attendance.sql holds the rules. Codes: P1601 read only,
-- P1602 day, P1603 the teacher's days have passed, P1604 the day's classes changed,
-- P1605 the students changed, P1606 the class changed.
BEGIN;

-- As whom the caller may change a class held on this date; refused otherwise.
CREATE FUNCTION public.class_attendance_assert_change(p_is_teacher boolean, p_is_head boolean, p_held_on date)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_as text := public.class_attendance_acting_as(p_is_teacher, p_is_head, p_held_on);
BEGIN
    IF v_as IS NULL AND p_is_teacher THEN
        RAISE EXCEPTION 'The days for changing this class have passed' USING ERRCODE = 'P1603';
    ELSIF v_as IS NULL THEN
        RAISE EXCEPTION 'Only the subject teacher or a Head of Department changes attendance' USING ERRCODE = 'P1601';
    END IF;
    RETURN v_as;
END;
$$;

-- Lock one class for a change, by someone who may make it and has seen its latest state.
CREATE FUNCTION public.class_attendance_lock(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_session uuid, p_version integer, OUT held_on date, OUT changed_as text
) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record; v_version integer;
BEGIN
    SELECT * INTO v_access FROM public.class_attendance_access(p_actor, p_tenant, p_offering);
    SELECT s.held_on, s.version INTO held_on, v_version FROM public.class_attendance_sessions s
    WHERE s.session_id = p_session AND s.academic_offering_id = p_offering AND s.institution_id = p_tenant
      AND s.removed_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Class not found' USING ERRCODE = 'P0002';
    END IF;
    changed_as := public.class_attendance_assert_change(v_access.is_teacher, v_access.is_head, held_on);
    IF p_version IS DISTINCT FROM v_version THEN
        RAISE EXCEPTION 'This class was changed by someone else' USING ERRCODE = 'P1606';
    END IF;
END;
$$;

-- Add a class with its marks. p_class_number says which class of that day it is: 1
-- for the first. It must be the next one, so a class nobody has seen yet, or the same
-- one saved twice, is refused instead of counted twice.
--
-- Every student who takes the subject needs a mark. Someone who joined after that day
-- may be left out: a class held before they came is not an absence.
CREATE FUNCTION public.mark_class_attendance(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_held_on date, p_class_number integer, p_marks jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record; v_as text; v_classes integer; v_order integer; v_session uuid; v_students integer;
BEGIN
    SELECT * INTO v_access FROM public.class_attendance_access(p_actor, p_tenant, p_offering);
    v_as := public.class_attendance_assert_change(v_access.is_teacher, v_access.is_head, p_held_on);
    IF (p_held_on BETWEEN v_access.editable_from AND v_access.editable_until) IS NOT TRUE THEN
        RAISE EXCEPTION 'Choose a day of the term that is not in the future' USING ERRCODE = 'P1602';
    END IF;
    SELECT count(*), COALESCE(max(s.day_order), 0) INTO v_classes, v_order
    FROM public.class_attendance_sessions s
    WHERE s.academic_offering_id = p_offering AND s.held_on = p_held_on AND s.removed_at IS NULL;
    IF p_class_number IS DISTINCT FROM v_classes + 1 THEN
        RAISE EXCEPTION 'The classes of this day have changed' USING ERRCODE = 'P1604';
    END IF;
    IF EXISTS (
        SELECT 1 FROM jsonb_object_keys(p_marks) k(student_id) WHERE NOT EXISTS (
            SELECT 1 FROM public.class_attendance_roster(p_tenant, p_offering) r
            WHERE r.student_id = k.student_id::uuid)
    ) OR EXISTS (
        SELECT 1 FROM public.class_attendance_roster(p_tenant, p_offering) r
        WHERE r.joined_on <= p_held_on AND NOT p_marks ? r.student_id::text
    ) OR COALESCE(p_marks, '{}'::jsonb) = '{}'::jsonb THEN
        RAISE EXCEPTION 'The students of this class have changed' USING ERRCODE = 'P1605';
    END IF;
    INSERT INTO public.class_attendance_sessions (institution_id, academic_offering_id, held_on, day_order, marked_by)
    VALUES (p_tenant, p_offering, p_held_on, v_order + 1, p_actor) RETURNING session_id INTO v_session;
    INSERT INTO public.class_attendance_marks (session_id, student_id, institution_id, mark)
    SELECT v_session, m.key::uuid, p_tenant, m.value FROM jsonb_each_text(p_marks) m;
    GET DIAGNOSTICS v_students = ROW_COUNT;
    INSERT INTO public.admin_audit_log (actor_user_id, institution_id, action, table_name, record_id, record_data)
    VALUES (p_actor, p_tenant, 'class.attendance.mark', 'class_attendance_sessions', v_session::text,
        jsonb_build_object('academic_offering_id', p_offering, 'held_on', p_held_on,
            'class_number', p_class_number, 'marked_as', v_as, 'student_count', v_students));
    RETURN jsonb_build_object('institution_id', p_tenant, 'session_id', v_session, 'version', 1,
        'changed_count', v_students);
END;
$$;

-- Correct some marks of a class; students left out keep theirs. A mark may go to
-- anyone marked in this class or taking the subject now. An empty mark takes one
-- back, only from someone who joined after that day.
CREATE FUNCTION public.correct_class_attendance(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_session uuid, p_version integer, p_marks jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_class record; v_changed integer; v_version integer := p_version;
BEGIN
    SELECT * INTO v_class FROM public.class_attendance_lock(p_actor, p_tenant, p_offering, p_session, p_version);
    IF EXISTS (
        SELECT 1 FROM jsonb_each_text(p_marks) n
        LEFT JOIN public.class_attendance_marks m ON m.session_id = p_session AND m.student_id = n.key::uuid
        LEFT JOIN public.class_attendance_roster(p_tenant, p_offering) r ON r.student_id = n.key::uuid
        WHERE COALESCE(m.student_id, r.student_id) IS NULL
           OR (n.value IS NULL AND (r.joined_on > v_class.held_on) IS NOT TRUE)
    ) THEN
        RAISE EXCEPTION 'The students of this class have changed' USING ERRCODE = 'P1605';
    END IF;
    INSERT INTO public.class_attendance_changes (session_id, student_id, institution_id, mark_before, mark_after,
        changed_by, changed_as)
    SELECT p_session, n.key::uuid, p_tenant, m.mark, n.value, p_actor, v_class.changed_as
    FROM jsonb_each_text(p_marks) n
    LEFT JOIN public.class_attendance_marks m ON m.session_id = p_session AND m.student_id = n.key::uuid
    WHERE m.mark IS DISTINCT FROM n.value;
    GET DIAGNOSTICS v_changed = ROW_COUNT;
    IF v_changed > 0 THEN
        DELETE FROM public.class_attendance_marks m USING jsonb_each_text(p_marks) n
        WHERE m.session_id = p_session AND m.student_id = n.key::uuid AND n.value IS NULL;
        INSERT INTO public.class_attendance_marks (session_id, student_id, institution_id, mark)
        SELECT p_session, n.key::uuid, p_tenant, n.value FROM jsonb_each_text(p_marks) n WHERE n.value IS NOT NULL
        ON CONFLICT (session_id, student_id) DO UPDATE SET mark = EXCLUDED.mark;
        UPDATE public.class_attendance_sessions SET version = version + 1, changed_by = p_actor, changed_at = now()
        WHERE session_id = p_session RETURNING version INTO v_version;
        INSERT INTO public.admin_audit_log (actor_user_id, institution_id, action, table_name, record_id, record_data)
        VALUES (p_actor, p_tenant, 'class.attendance.correct', 'class_attendance_sessions', p_session::text,
            jsonb_build_object('academic_offering_id', p_offering, 'held_on', v_class.held_on,
                'changed_as', v_class.changed_as, 'student_count', v_changed));
    END IF;
    RETURN jsonb_build_object('institution_id', p_tenant, 'session_id', p_session, 'version', v_version,
        'changed_count', v_changed);
END;
$$;

-- Take back a class that was not held, or was marked for the wrong day. It stops
-- counting for everyone; the record and its marks are kept.
CREATE FUNCTION public.remove_class_attendance(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_session uuid, p_version integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_class record;
BEGIN
    SELECT * INTO v_class FROM public.class_attendance_lock(p_actor, p_tenant, p_offering, p_session, p_version);
    UPDATE public.class_attendance_sessions SET version = version + 1, removed_by = p_actor, removed_at = now()
    WHERE session_id = p_session;
    INSERT INTO public.admin_audit_log (actor_user_id, institution_id, action, table_name, record_id, record_data)
    VALUES (p_actor, p_tenant, 'class.attendance.remove', 'class_attendance_sessions', p_session::text,
        jsonb_build_object('academic_offering_id', p_offering, 'held_on', v_class.held_on,
            'removed_as', v_class.changed_as));
    RETURN jsonb_build_object('institution_id', p_tenant, 'session_id', p_session, 'version', p_version + 1,
        'changed_count', 0);
END;
$$;

REVOKE ALL ON FUNCTION public.class_attendance_assert_change(boolean, boolean, date),
    public.class_attendance_lock(uuid, uuid, uuid, uuid, integer),
    public.mark_class_attendance(uuid, uuid, uuid, date, integer, jsonb),
    public.correct_class_attendance(uuid, uuid, uuid, uuid, integer, jsonb),
    public.remove_class_attendance(uuid, uuid, uuid, uuid, integer)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.mark_class_attendance(uuid, uuid, uuid, date, integer, jsonb),
    public.correct_class_attendance(uuid, uuid, uuid, uuid, integer, jsonb),
    public.remove_class_attendance(uuid, uuid, uuid, uuid, integer)
    TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
