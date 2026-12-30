-- Class timetables, part 5: saving a draft, publishing it, and discarding a draft or
-- withdrawing a timetable that has not begun. Every command checks again who is asking,
-- and is written to the audit log. 20261231000000_class_timetables.sql holds the rules.
-- Codes: P1801 read only, P1804 a subject, period or day is no longer available, P1805
-- changed by someone else, P1806 clashes, P1807 start date, P1808 no classes, P1809
-- already in use.
BEGIN;

-- Begin a change of one section's timetable, by someone who may make it and has seen its
-- latest state.
CREATE FUNCTION public.class_timetable_begin(p_actor uuid, p_tenant uuid, p_section uuid, p_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NOT (SELECT a.can_change FROM public.class_timetable_access(p_actor, p_tenant, p_section) a) THEN
        RAISE EXCEPTION 'Only an administrator or a Head of Department changes a timetable' USING ERRCODE = 'P1801';
    END IF;
    PERFORM public.class_timetable_lock(p_tenant);
    IF p_version IS DISTINCT FROM (
        SELECT COALESCE(max(t.version), 0) FROM public.class_timetables t WHERE t.academic_section_id = p_section) THEN
        RAISE EXCEPTION 'This timetable was changed by someone else' USING ERRCODE = 'P1805';
    END IF;
END;
$$;

-- A timetable starts today or later, within the section's term.
CREATE FUNCTION public.class_timetable_assert_start(p_actor uuid, p_tenant uuid, p_section uuid, p_starts_on date)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.class_timetable_access(p_actor, p_tenant, p_section) a
                   WHERE p_starts_on BETWEEN GREATEST(a.today, a.term_starts_on) AND a.term_ends_on) THEN
        RAISE EXCEPTION 'Choose a day of the term that has not passed' USING ERRCODE = 'P1807';
    END IF;
END;
$$;

CREATE FUNCTION public.class_timetable_log(
    p_actor uuid, p_tenant uuid, p_section uuid, p_timetable uuid, p_action text, p_data jsonb
) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
    INSERT INTO public.admin_audit_log (actor_user_id, institution_id, action, table_name, record_id, record_data)
    VALUES (p_actor, p_tenant, 'class.timetable.' || p_action, 'class_timetables', p_timetable::text,
        jsonb_build_object('academic_section_id', p_section) || p_data);
$$;

-- Save the whole week as the section's draft; the first save makes it. A draft may hold
-- clashes, but only subjects of the section, in periods and on days that have classes.
CREATE FUNCTION public.save_class_timetable(
    p_actor uuid, p_tenant uuid, p_section uuid, p_version integer, p_starts_on date, p_entries jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_timetable uuid; v_count integer;
BEGIN
    PERFORM public.class_timetable_begin(p_actor, p_tenant, p_section, p_version);
    PERFORM public.class_timetable_assert_start(p_actor, p_tenant, p_section, p_starts_on);
    IF EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_entries) n
        WHERE NOT EXISTS (
            SELECT 1 FROM public.academic_offerings o
            JOIN public.college_periods p ON p.institution_id = o.institution_id
            JOIN public.college_schedules c ON c.institution_id = o.institution_id
            WHERE o.academic_offering_id = (n ->> 'academic_offering_id')::uuid AND o.academic_section_id = p_section
              AND o.institution_id = p_tenant AND o.is_active
              AND p.period_id = (n ->> 'period_id')::uuid AND p.place IS NOT NULL AND NOT p.is_break
              AND (n ->> 'weekday')::smallint = ANY (c.working_days))
    ) THEN
        RAISE EXCEPTION 'A subject, period or day is no longer available' USING ERRCODE = 'P1804';
    END IF;
    UPDATE public.class_timetables SET starts_on = p_starts_on, version = p_version + 1, changed_by = p_actor, changed_at = now()
    WHERE academic_section_id = p_section AND published_at IS NULL AND removed_at IS NULL
    RETURNING timetable_id INTO v_timetable;
    IF NOT FOUND THEN
        INSERT INTO public.class_timetables (institution_id, academic_section_id, starts_on, version, changed_by)
        VALUES (p_tenant, p_section, p_starts_on, p_version + 1, p_actor) RETURNING timetable_id INTO v_timetable;
    END IF;
    DELETE FROM public.class_timetable_entries WHERE timetable_id = v_timetable;
    INSERT INTO public.class_timetable_entries (timetable_id, weekday, period_id, academic_offering_id, institution_id, room, for_group)
    SELECT v_timetable, (n ->> 'weekday')::smallint, (n ->> 'period_id')::uuid, (n ->> 'academic_offering_id')::uuid,
           p_tenant, NULLIF(btrim(n ->> 'room'), ''), COALESCE((n ->> 'for_group')::boolean, false)
    FROM jsonb_array_elements(p_entries) n;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    PERFORM public.class_timetable_log(p_actor, p_tenant, p_section, v_timetable, 'save',
        jsonb_build_object('starts_on', p_starts_on, 'entry_count', v_count));
    RETURN jsonb_build_object('institution_id', p_tenant, 'timetable_id', v_timetable, 'version', p_version + 1);
END;
$$;

-- Show the draft to teachers and students from its start date. A timetable that would
-- have begun on that day or later is replaced; an earlier one ends the day before.
CREATE FUNCTION public.publish_class_timetable(p_actor uuid, p_tenant uuid, p_section uuid, p_version integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_draft public.class_timetables; v_replaced uuid[];
BEGIN
    PERFORM public.class_timetable_begin(p_actor, p_tenant, p_section, p_version);
    SELECT t.* INTO v_draft FROM public.class_timetables t
    WHERE t.academic_section_id = p_section AND t.published_at IS NULL AND t.removed_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'There is no draft to publish' USING ERRCODE = 'P0002';
    END IF;
    PERFORM public.class_timetable_assert_start(p_actor, p_tenant, p_section, v_draft.starts_on);
    IF NOT EXISTS (SELECT 1 FROM public.class_timetable_entries e WHERE e.timetable_id = v_draft.timetable_id) THEN
        RAISE EXCEPTION 'This timetable has no classes' USING ERRCODE = 'P1808';
    END IF;
    IF EXISTS (SELECT 1 FROM public.class_timetable_clashes(p_tenant, v_draft.timetable_id) c WHERE c.blocks) THEN
        RAISE EXCEPTION 'This timetable has clashes' USING ERRCODE = 'P1806';
    END IF;
    WITH replaced AS (
        UPDATE public.class_timetables SET removed_by = p_actor, removed_at = now()
        WHERE academic_section_id = p_section AND published_at IS NOT NULL AND removed_at IS NULL
          AND starts_on >= v_draft.starts_on RETURNING timetable_id
    ) SELECT array_agg(r.timetable_id) INTO v_replaced FROM replaced r;
    UPDATE public.class_timetables SET version = p_version + 1, published_by = p_actor, published_at = now()
    WHERE timetable_id = v_draft.timetable_id;
    PERFORM public.class_timetable_log(p_actor, p_tenant, p_section, v_draft.timetable_id, 'publish',
        jsonb_build_object('starts_on', v_draft.starts_on, 'replaced', COALESCE(to_jsonb(v_replaced), '[]'::jsonb)));
    RETURN jsonb_build_object('institution_id', p_tenant, 'timetable_id', v_draft.timetable_id, 'version', p_version + 1);
END;
$$;

-- Discard a draft, or withdraw a published timetable that has not begun; the one before
-- it then goes on. A timetable already in use is only replaced, by publishing another.
CREATE FUNCTION public.remove_class_timetable(
    p_actor uuid, p_tenant uuid, p_section uuid, p_version integer, p_timetable uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_row public.class_timetables;
BEGIN
    PERFORM public.class_timetable_begin(p_actor, p_tenant, p_section, p_version);
    SELECT t.* INTO v_row FROM public.class_timetables t
    WHERE t.timetable_id = p_timetable AND t.academic_section_id = p_section AND t.removed_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Timetable not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_row.published_at IS NOT NULL AND v_row.starts_on <= public.college_today(p_tenant) THEN
        RAISE EXCEPTION 'This timetable is already in use' USING ERRCODE = 'P1809';
    END IF;
    UPDATE public.class_timetables SET version = p_version + 1, removed_by = p_actor, removed_at = now()
    WHERE timetable_id = p_timetable;
    PERFORM public.class_timetable_log(p_actor, p_tenant, p_section, p_timetable, 'remove',
        jsonb_build_object('starts_on', v_row.starts_on, 'was_published', v_row.published_at IS NOT NULL));
    RETURN jsonb_build_object('institution_id', p_tenant, 'timetable_id', p_timetable, 'version', p_version + 1);
END;
$$;

REVOKE ALL ON FUNCTION public.class_timetable_begin(uuid, uuid, uuid, integer),
    public.class_timetable_assert_start(uuid, uuid, uuid, date),
    public.class_timetable_log(uuid, uuid, uuid, uuid, text, jsonb),
    public.save_class_timetable(uuid, uuid, uuid, integer, date, jsonb),
    public.publish_class_timetable(uuid, uuid, uuid, integer),
    public.remove_class_timetable(uuid, uuid, uuid, integer, uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_class_timetable(uuid, uuid, uuid, integer, date, jsonb),
    public.publish_class_timetable(uuid, uuid, uuid, integer),
    public.remove_class_timetable(uuid, uuid, uuid, integer, uuid)
    TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
