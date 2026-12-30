-- Class timetables, part 2: the college's period times, working days, time zone and
-- holidays. Everyone who makes timetables reads them; only an administrator with
-- Academic Setup access changes them, and every change is written to the audit log.
--
-- A new time applies to every timetable at once. A period or a working day that a
-- timetable still uses, now, later or in a draft, cannot be taken away.
-- Codes: P1801 not allowed to change, P1802 times that do not fit together, P1803 still
-- used by a timetable, P1805 changed by someone else.
BEGIN;

-- The weekdays and periods that timetables use from today on, drafts included.
CREATE FUNCTION public.college_schedule_in_use(p_tenant uuid)
RETURNS TABLE (weekday smallint, period_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT DISTINCT e.weekday, e.period_id
    FROM public.class_timetable_spans(p_tenant) s
    JOIN public.class_timetable_entries e ON e.timetable_id = s.timetable_id
    WHERE s.days && daterange(public.college_today(p_tenant), NULL);
$$;

-- The college day as timetables are read against it. Without a schedule there are no
-- periods and the version is 0.
CREATE FUNCTION public.college_schedule_json(p_tenant uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT jsonb_build_object('time_zone', public.college_time_zone(p_tenant),
        'today', public.college_today(p_tenant), 'schedule_version', COALESCE(max(c.version), 0),
        'working_days', COALESCE((SELECT to_jsonb(d.working_days) FROM public.college_schedules d
                                  WHERE d.institution_id = p_tenant), '[]'::jsonb),
        'periods', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('period_id', p.period_id, 'name', p.name,
                'starts_at', to_char(p.starts_at, 'HH24:MI'), 'ends_at', to_char(p.ends_at, 'HH24:MI'),
                'is_break', p.is_break) ORDER BY p.place)
            FROM public.college_periods p WHERE p.institution_id = p_tenant AND p.place IS NOT NULL), '[]'::jsonb))
    FROM public.college_schedules c WHERE c.institution_id = p_tenant;
$$;

CREATE FUNCTION public.read_college_schedule(p_actor uuid, p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_maker record;
BEGIN
    SELECT * INTO v_maker FROM public.class_timetable_maker(p_actor, p_tenant);
    RETURN public.college_schedule_json(p_tenant) || jsonb_build_object(
        'institution_id', p_tenant, 'can_change', v_maker.is_admin,
        'used_weekdays', COALESCE((
            SELECT jsonb_agg(DISTINCT u.weekday) FROM public.college_schedule_in_use(p_tenant) u), '[]'::jsonb),
        'used_period_ids', COALESCE((
            SELECT jsonb_agg(DISTINCT u.period_id) FROM public.college_schedule_in_use(p_tenant) u), '[]'::jsonb),
        'holidays', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('holiday_id', h.holiday_id, 'name', h.name,
                'starts_on', h.starts_on, 'ends_on', h.ends_on) ORDER BY h.starts_on, h.ends_on, h.name)
            FROM public.college_holidays h WHERE h.institution_id = p_tenant), '[]'::jsonb));
END;
$$;

-- Everything that changes periods or timetables waits here, so a period is never taken
-- away while a timetable that uses it is being saved, and two sections never publish
-- the same teacher at once.
CREATE FUNCTION public.class_timetable_lock(p_tenant uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
    SELECT pg_advisory_xact_lock(hashtextextended('class-timetables:' || p_tenant::text, 0));
$$;

CREATE FUNCTION public.college_schedule_assert_admin(p_actor uuid, p_tenant uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NOT (SELECT m.is_admin FROM public.class_timetable_maker(p_actor, p_tenant) m) THEN
        RAISE EXCEPTION 'Only an administrator changes the college day' USING ERRCODE = 'P1801';
    END IF;
    PERFORM public.class_timetable_lock(p_tenant);
END;
$$;

CREATE FUNCTION public.college_schedule_log(
    p_actor uuid, p_tenant uuid, p_action text, p_table text, p_record text, p_data jsonb
) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
    INSERT INTO public.admin_audit_log (actor_user_id, institution_id, action, table_name, record_id, record_data)
    VALUES (p_actor, p_tenant, p_action, p_table, p_record, p_data);
$$;

-- Set the whole college day. A period keeps its ID, and so its place in timetables,
-- when its name or times change; one without an ID is new, and one left out is taken away.
CREATE FUNCTION public.save_college_schedule(
    p_actor uuid, p_tenant uuid, p_version integer, p_time_zone text, p_working_days smallint[], p_periods jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_before jsonb;
BEGIN
    PERFORM public.college_schedule_assert_admin(p_actor, p_tenant);
    v_before := public.college_schedule_json(p_tenant);
    IF p_version IS DISTINCT FROM (v_before ->> 'schedule_version')::integer OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(p_periods) n
        WHERE n ->> 'period_id' IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.college_periods p
            WHERE p.period_id = (n ->> 'period_id')::uuid AND p.institution_id = p_tenant AND p.place IS NOT NULL)
    ) THEN
        RAISE EXCEPTION 'The college day was changed by someone else' USING ERRCODE = 'P1805';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names z WHERE z.name = p_time_zone) THEN
        RAISE EXCEPTION 'Unknown time zone' USING ERRCODE = 'P1802';
    END IF;
    INSERT INTO public.college_schedules (institution_id, time_zone, working_days, changed_by)
    VALUES (p_tenant, p_time_zone, ARRAY(SELECT DISTINCT d FROM unnest(p_working_days) d ORDER BY d), p_actor)
    ON CONFLICT (institution_id) DO UPDATE SET time_zone = EXCLUDED.time_zone, working_days = EXCLUDED.working_days,
        version = public.college_schedules.version + 1, changed_by = EXCLUDED.changed_by, changed_at = now();
    UPDATE public.college_periods SET place = NULL WHERE institution_id = p_tenant AND place IS NOT NULL;
    INSERT INTO public.college_periods (period_id, institution_id, name, starts_at, ends_at, is_break, place)
    SELECT COALESCE((n ->> 'period_id')::uuid, gen_random_uuid()), p_tenant, btrim(n ->> 'name'),
           (n ->> 'starts_at')::time, (n ->> 'ends_at')::time, (n ->> 'is_break')::boolean,
           row_number() OVER (ORDER BY (n ->> 'starts_at')::time)
    FROM jsonb_array_elements(p_periods) n
    ON CONFLICT (period_id) DO UPDATE SET name = EXCLUDED.name, starts_at = EXCLUDED.starts_at,
        ends_at = EXCLUDED.ends_at, is_break = EXCLUDED.is_break, place = EXCLUDED.place;
    IF NOT EXISTS (
        SELECT 1 FROM public.college_periods p WHERE p.institution_id = p_tenant AND p.place IS NOT NULL AND NOT p.is_break
    ) OR EXISTS (
        SELECT 1 FROM public.college_periods a JOIN public.college_periods b
            ON b.institution_id = a.institution_id AND b.place > a.place AND b.starts_at < a.ends_at
        WHERE a.institution_id = p_tenant
    ) THEN
        RAISE EXCEPTION 'Periods must follow one another, and one of them must be for classes' USING ERRCODE = 'P1802';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.college_schedule_in_use(p_tenant) u
        JOIN public.college_periods p ON p.period_id = u.period_id
        WHERE p.place IS NULL OR p.is_break OR NOT u.weekday = ANY (p_working_days)
    ) THEN
        RAISE EXCEPTION 'A timetable still uses this period or day' USING ERRCODE = 'P1803';
    END IF;
    PERFORM public.college_schedule_log(p_actor, p_tenant, 'college.schedule.update', 'college_schedules',
        p_tenant::text, jsonb_build_object('before', v_before - 'today', 'after',
            public.college_schedule_json(p_tenant) - 'today'));
    RETURN jsonb_build_object('institution_id', p_tenant, 'schedule_version', p_version + 1);
END;
$$;

CREATE FUNCTION public.add_college_holiday(p_actor uuid, p_tenant uuid, p_name text, p_starts_on date, p_ends_on date)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_holiday uuid;
BEGIN
    PERFORM public.college_schedule_assert_admin(p_actor, p_tenant);
    INSERT INTO public.college_holidays (institution_id, name, starts_on, ends_on, added_by)
    VALUES (p_tenant, btrim(p_name), p_starts_on, p_ends_on, p_actor) RETURNING holiday_id INTO v_holiday;
    PERFORM public.college_schedule_log(p_actor, p_tenant, 'college.holiday.add', 'college_holidays', v_holiday::text,
        jsonb_build_object('name', btrim(p_name), 'starts_on', p_starts_on, 'ends_on', p_ends_on));
    RETURN jsonb_build_object('institution_id', p_tenant, 'holiday_id', v_holiday);
END;
$$;

-- Nothing refers to a holiday, so it is deleted. The audit log keeps what it was.
CREATE FUNCTION public.remove_college_holiday(p_actor uuid, p_tenant uuid, p_holiday uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_row public.college_holidays;
BEGIN
    PERFORM public.college_schedule_assert_admin(p_actor, p_tenant);
    DELETE FROM public.college_holidays WHERE holiday_id = p_holiday AND institution_id = p_tenant RETURNING * INTO v_row;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Holiday not found' USING ERRCODE = 'P0002';
    END IF;
    PERFORM public.college_schedule_log(p_actor, p_tenant, 'college.holiday.remove', 'college_holidays', p_holiday::text,
        jsonb_build_object('name', v_row.name, 'starts_on', v_row.starts_on, 'ends_on', v_row.ends_on));
    RETURN jsonb_build_object('institution_id', p_tenant, 'holiday_id', p_holiday);
END;
$$;

REVOKE ALL ON FUNCTION public.college_schedule_in_use(uuid), public.college_schedule_json(uuid),
    public.read_college_schedule(uuid, uuid), public.class_timetable_lock(uuid),
    public.college_schedule_assert_admin(uuid, uuid),
    public.college_schedule_log(uuid, uuid, text, text, text, jsonb),
    public.save_college_schedule(uuid, uuid, integer, text, smallint[], jsonb),
    public.add_college_holiday(uuid, uuid, text, date, date), public.remove_college_holiday(uuid, uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.read_college_schedule(uuid, uuid),
    public.save_college_schedule(uuid, uuid, integer, text, smallint[], jsonb),
    public.add_college_holiday(uuid, uuid, text, date, date), public.remove_college_holiday(uuid, uuid, uuid)
    TO service_role;

COMMIT;
