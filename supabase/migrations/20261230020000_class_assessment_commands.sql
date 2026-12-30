-- Class assessments, part 3: adding an assessment, entering, publishing and correcting
-- its marks, and removing it. Every command checks again who is asking, and is written
-- to the audit log. 20261230000000_class_assessments.sql holds the rules. Codes: P1701
-- read only, P1702 day, P1703 the teacher's days have passed, P1704 the students
-- changed, P1705 the assessment changed, P1706 a mark above the maximum, P1707 marks
-- are missing, P1708 already published.
BEGIN;

-- As whom the caller may change an assessment; refused otherwise.
CREATE FUNCTION public.class_assessment_assert_change(p_is_teacher boolean, p_is_head boolean, p_published_at timestamptz)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_as text := public.class_assessment_acting_as(p_is_teacher, p_is_head, p_published_at);
BEGIN
    IF v_as IS NULL AND p_is_teacher THEN
        RAISE EXCEPTION 'The days for correcting these marks have passed' USING ERRCODE = 'P1703';
    ELSIF v_as IS NULL THEN
        RAISE EXCEPTION 'Only the subject teacher enters marks' USING ERRCODE = 'P1701';
    END IF;
    RETURN v_as;
END;
$$;

CREATE FUNCTION public.class_assessment_assert_day(p_held_on date, p_from date, p_until date)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
    IF (p_held_on BETWEEN p_from AND p_until) IS NOT TRUE THEN
        RAISE EXCEPTION 'Choose a day of the term that is not in the future' USING ERRCODE = 'P1702';
    END IF;
END;
$$;

-- Lock one assessment for a change, by someone who may make it and has seen its
-- latest state.
CREATE FUNCTION public.class_assessment_lock(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_assessment uuid, p_version integer,
    OUT assessment public.class_assessments, OUT changed_as text, OUT held_from date, OUT held_until date
) LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record;
BEGIN
    SELECT * INTO v_access FROM public.class_assessment_access(p_actor, p_tenant, p_offering);
    SELECT a.* INTO assessment FROM public.class_assessments a
    WHERE a.assessment_id = p_assessment AND a.academic_offering_id = p_offering AND a.institution_id = p_tenant
      AND a.removed_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Assessment not found' USING ERRCODE = 'P0002';
    END IF;
    changed_as := public.class_assessment_assert_change(v_access.is_teacher, v_access.is_head, assessment.published_at);
    IF p_version IS DISTINCT FROM assessment.version THEN
        RAISE EXCEPTION 'This assessment was changed by someone else' USING ERRCODE = 'P1705';
    END IF;
    held_from := v_access.held_from;
    held_until := v_access.held_until;
END;
$$;

CREATE FUNCTION public.class_assessment_log(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_assessment uuid, p_action text, p_data jsonb
) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
    INSERT INTO public.admin_audit_log (actor_user_id, institution_id, action, table_name, record_id, record_data)
    VALUES (p_actor, p_tenant, 'class.assessment.' || p_action, 'class_assessments', p_assessment::text,
        jsonb_build_object('academic_offering_id', p_offering) || p_data);
$$;

-- Add an assessment as a draft without marks. Only the subject teacher does.
CREATE FUNCTION public.create_class_assessment(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_name text, p_kind text, p_held_on date,
    p_maximum numeric, p_pass_mark numeric
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record; v_assessment uuid;
BEGIN
    SELECT * INTO v_access FROM public.class_assessment_access(p_actor, p_tenant, p_offering);
    PERFORM public.class_assessment_assert_change(v_access.is_teacher, v_access.is_head, NULL);
    PERFORM public.class_assessment_assert_day(p_held_on, v_access.held_from, v_access.held_until);
    INSERT INTO public.class_assessments (institution_id, academic_offering_id, name, kind, held_on, maximum,
        pass_mark, created_by)
    VALUES (p_tenant, p_offering, btrim(p_name), p_kind, p_held_on, p_maximum, p_pass_mark, p_actor)
    RETURNING assessment_id INTO v_assessment;
    PERFORM public.class_assessment_log(p_actor, p_tenant, p_offering, v_assessment, 'create', jsonb_build_object(
        'name', btrim(p_name), 'kind', p_kind, 'held_on', p_held_on, 'maximum', p_maximum, 'pass_mark', p_pass_mark));
    RETURN jsonb_build_object('institution_id', p_tenant, 'assessment_id', v_assessment, 'version', 1);
END;
$$;

-- Change what an assessment is called, its kind, day, maximum or pass mark. The log
-- keeps what they were. The day moves only within the days it could have been added.
CREATE FUNCTION public.update_class_assessment(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_assessment uuid, p_version integer, p_name text, p_kind text,
    p_held_on date, p_maximum numeric, p_pass_mark numeric
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lock record; v_version integer;
BEGIN
    SELECT * INTO v_lock FROM public.class_assessment_lock(p_actor, p_tenant, p_offering, p_assessment, p_version);
    IF p_held_on IS DISTINCT FROM (v_lock.assessment).held_on THEN
        PERFORM public.class_assessment_assert_day(p_held_on, v_lock.held_from, v_lock.held_until);
    END IF;
    IF EXISTS (SELECT 1 FROM public.class_assessment_marks m WHERE m.assessment_id = p_assessment AND m.score > p_maximum) THEN
        RAISE EXCEPTION 'A mark is above the maximum' USING ERRCODE = 'P1706';
    END IF;
    UPDATE public.class_assessments SET name = btrim(p_name), kind = p_kind, held_on = p_held_on, maximum = p_maximum,
        pass_mark = p_pass_mark, version = version + 1, changed_by = p_actor, changed_at = now()
    WHERE assessment_id = p_assessment RETURNING version INTO v_version;
    PERFORM public.class_assessment_log(p_actor, p_tenant, p_offering, p_assessment, 'update', jsonb_build_object(
        'changed_as', v_lock.changed_as, 'name', btrim(p_name), 'kind', p_kind, 'held_on', p_held_on,
        'maximum', p_maximum, 'pass_mark', p_pass_mark, 'before', jsonb_build_object(
            'name', (v_lock.assessment).name, 'kind', (v_lock.assessment).kind, 'held_on', (v_lock.assessment).held_on,
            'maximum', (v_lock.assessment).maximum, 'pass_mark', (v_lock.assessment).pass_mark)));
    RETURN jsonb_build_object('institution_id', p_tenant, 'assessment_id', p_assessment, 'version', v_version);
END;
$$;

-- Enter or correct some marks; students left out keep theirs. A mark is a number, or
-- "absent", and may go to anyone marked here or taking the subject now. An empty mark
-- takes one back: anyone's in a draft, and after publishing only from someone who
-- joined after that day. Changes to published marks are kept as corrections.
CREATE FUNCTION public.save_class_assessment_marks(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_assessment uuid, p_version integer, p_marks jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lock record; v_published boolean; v_changed integer; v_version integer := p_version;
BEGIN
    SELECT * INTO v_lock FROM public.class_assessment_lock(p_actor, p_tenant, p_offering, p_assessment, p_version);
    v_published := (v_lock.assessment).published_at IS NOT NULL;
    IF EXISTS (
        SELECT 1 FROM jsonb_each(p_marks) n
        LEFT JOIN public.class_assessment_marks m ON m.assessment_id = p_assessment AND m.student_id = n.key::uuid
        LEFT JOIN public.class_attendance_roster(p_tenant, p_offering) r ON r.student_id = n.key::uuid
        WHERE COALESCE(m.student_id, r.student_id) IS NULL
           OR (v_published AND n.value = 'null' AND (r.joined_on > (v_lock.assessment).held_on) IS NOT TRUE)
    ) THEN
        RAISE EXCEPTION 'The students of this class have changed' USING ERRCODE = 'P1704';
    END IF;
    IF EXISTS (
        SELECT 1 FROM jsonb_each(p_marks) n WHERE CASE jsonb_typeof(n.value)
            WHEN 'null' THEN false WHEN 'string' THEN n.value <> '"absent"'
            WHEN 'number' THEN n.value::numeric NOT BETWEEN 0 AND (v_lock.assessment).maximum
                OR n.value::numeric <> round(n.value::numeric, 2)
            ELSE true END
    ) THEN
        RAISE EXCEPTION 'Enter a mark from 0 to the maximum' USING ERRCODE = 'P1706';
    END IF;
    SELECT count(*) INTO v_changed FROM jsonb_each(p_marks) n
    LEFT JOIN public.class_assessment_marks m ON m.assessment_id = p_assessment AND m.student_id = n.key::uuid
    WHERE public.class_assessment_mark(m.student_id IS NOT NULL, m.score) IS DISTINCT FROM NULLIF(n.value, 'null');
    IF v_changed > 0 THEN
        IF v_published THEN
            INSERT INTO public.class_assessment_changes (assessment_id, student_id, institution_id, mark_before,
                mark_after, changed_by, changed_as)
            SELECT p_assessment, n.key::uuid, p_tenant, b.mark, NULLIF(n.value, 'null'), p_actor, v_lock.changed_as
            FROM jsonb_each(p_marks) n
            LEFT JOIN public.class_assessment_marks m ON m.assessment_id = p_assessment AND m.student_id = n.key::uuid
            CROSS JOIN LATERAL public.class_assessment_mark(m.student_id IS NOT NULL, m.score) b(mark)
            WHERE b.mark IS DISTINCT FROM NULLIF(n.value, 'null');
        END IF;
        DELETE FROM public.class_assessment_marks m USING jsonb_each(p_marks) n
        WHERE m.assessment_id = p_assessment AND m.student_id = n.key::uuid AND n.value = 'null';
        INSERT INTO public.class_assessment_marks (assessment_id, student_id, institution_id, score)
        SELECT p_assessment, n.key::uuid, p_tenant, CASE WHEN jsonb_typeof(n.value) = 'number' THEN n.value::numeric END
        FROM jsonb_each(p_marks) n WHERE n.value <> 'null'
        ON CONFLICT (assessment_id, student_id) DO UPDATE SET score = EXCLUDED.score;
        UPDATE public.class_assessments SET version = version + 1, changed_by = p_actor, changed_at = now()
        WHERE assessment_id = p_assessment RETURNING version INTO v_version;
        PERFORM public.class_assessment_log(p_actor, p_tenant, p_offering, p_assessment,
            CASE WHEN v_published THEN 'correct' ELSE 'enter' END,
            jsonb_build_object('changed_as', v_lock.changed_as, 'student_count', v_changed));
    END IF;
    RETURN jsonb_build_object('institution_id', p_tenant, 'assessment_id', p_assessment, 'version', v_version,
        'changed_count', v_changed);
END;
$$;

-- Show a draft's marks to its students. Everyone who took the subject by that day
-- needs a mark or "absent" first. A published assessment does not become a draft again.
CREATE FUNCTION public.publish_class_assessment(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_assessment uuid, p_version integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lock record; v_version integer; v_students integer;
BEGIN
    SELECT * INTO v_lock FROM public.class_assessment_lock(p_actor, p_tenant, p_offering, p_assessment, p_version);
    IF (v_lock.assessment).published_at IS NOT NULL THEN
        RAISE EXCEPTION 'These marks are already published' USING ERRCODE = 'P1708';
    END IF;
    SELECT count(*) INTO v_students FROM public.class_assessment_marks m WHERE m.assessment_id = p_assessment;
    IF v_students = 0 OR EXISTS (
        SELECT 1 FROM public.class_attendance_roster(p_tenant, p_offering) r
        WHERE r.joined_on <= (v_lock.assessment).held_on AND NOT EXISTS (
            SELECT 1 FROM public.class_assessment_marks m
            WHERE m.assessment_id = p_assessment AND m.student_id = r.student_id)
    ) THEN
        RAISE EXCEPTION 'Some students have no mark yet' USING ERRCODE = 'P1707';
    END IF;
    UPDATE public.class_assessments SET version = version + 1, published_by = p_actor, published_at = now()
    WHERE assessment_id = p_assessment RETURNING version INTO v_version;
    PERFORM public.class_assessment_log(p_actor, p_tenant, p_offering, p_assessment, 'publish',
        jsonb_build_object('student_count', v_students));
    RETURN jsonb_build_object('institution_id', p_tenant, 'assessment_id', p_assessment, 'version', v_version);
END;
$$;

-- Take back an assessment added by mistake. It stops counting for everyone; the
-- record, its marks and its corrections are kept.
CREATE FUNCTION public.remove_class_assessment(
    p_actor uuid, p_tenant uuid, p_offering uuid, p_assessment uuid, p_version integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_lock record;
BEGIN
    SELECT * INTO v_lock FROM public.class_assessment_lock(p_actor, p_tenant, p_offering, p_assessment, p_version);
    UPDATE public.class_assessments SET version = version + 1, removed_by = p_actor, removed_at = now()
    WHERE assessment_id = p_assessment;
    PERFORM public.class_assessment_log(p_actor, p_tenant, p_offering, p_assessment, 'remove', jsonb_build_object(
        'removed_as', v_lock.changed_as, 'name', (v_lock.assessment).name,
        'was_published', (v_lock.assessment).published_at IS NOT NULL));
    RETURN jsonb_build_object('institution_id', p_tenant, 'assessment_id', p_assessment, 'version', p_version + 1);
END;
$$;

REVOKE ALL ON FUNCTION public.class_assessment_assert_change(boolean, boolean, timestamptz),
    public.class_assessment_assert_day(date, date, date),
    public.class_assessment_lock(uuid, uuid, uuid, uuid, integer),
    public.class_assessment_log(uuid, uuid, uuid, uuid, text, jsonb),
    public.create_class_assessment(uuid, uuid, uuid, text, text, date, numeric, numeric),
    public.update_class_assessment(uuid, uuid, uuid, uuid, integer, text, text, date, numeric, numeric),
    public.save_class_assessment_marks(uuid, uuid, uuid, uuid, integer, jsonb),
    public.publish_class_assessment(uuid, uuid, uuid, uuid, integer),
    public.remove_class_assessment(uuid, uuid, uuid, uuid, integer)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION
    public.create_class_assessment(uuid, uuid, uuid, text, text, date, numeric, numeric),
    public.update_class_assessment(uuid, uuid, uuid, uuid, integer, text, text, date, numeric, numeric),
    public.save_class_assessment_marks(uuid, uuid, uuid, uuid, integer, jsonb),
    public.publish_class_assessment(uuid, uuid, uuid, uuid, integer),
    public.remove_class_assessment(uuid, uuid, uuid, uuid, integer)
    TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
