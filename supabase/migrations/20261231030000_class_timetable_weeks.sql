-- Class timetables, part 4: a teacher's and a student's own week. Both are read from the
-- published timetables, day by day, so a holiday, a timetable that takes over in the
-- middle of a week and the end of a term all show on the right day.
BEGIN;

-- One week, Monday to Sunday, of some subject classes. For a teacher only the days they
-- are assigned count. Periods that follow each other directly, with the same subject and
-- room, are one class.
CREATE FUNCTION public.class_timetable_week(p_tenant uuid, p_day date, p_offerings uuid[], p_teacher uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    WITH week AS (
        SELECT d.monday + n AS day, n + 1 AS weekday
        FROM (SELECT p_day - extract(isodow FROM p_day)::integer + 1) d(monday), generate_series(0, 6) n
    ), published AS MATERIALIZED (
        SELECT s.timetable_id, s.days FROM public.class_timetable_spans(p_tenant) s
        WHERE NOT s.is_draft AND EXISTS (
            SELECT 1 FROM public.class_timetable_entries e
            WHERE e.timetable_id = s.timetable_id AND e.academic_offering_id = ANY (p_offerings))
    ), holidays AS (
        SELECT w.day, string_agg(h.name, ', ' ORDER BY h.name) AS name
        FROM week w JOIN public.college_holidays h ON h.institution_id = p_tenant AND w.day BETWEEN h.starts_on AND h.ends_on
        GROUP BY w.day
    ), periods AS (
        SELECT w.day, e.academic_offering_id, e.room, e.for_group, p.period_id, p.name, p.starts_at, p.ends_at,
               -- The same for periods next to each other. A period taken out since stands alone.
               COALESCE((p.place - row_number() OVER (
                   PARTITION BY w.day, e.academic_offering_id, e.room, e.for_group, p.place IS NULL
                   ORDER BY p.place))::text, p.period_id::text) AS run
        FROM week w
        JOIN published s ON s.days @> w.day
        JOIN public.class_timetable_entries e ON e.timetable_id = s.timetable_id AND e.weekday = w.weekday
        JOIN public.college_periods p ON p.period_id = e.period_id
        JOIN public.academic_offerings o ON o.academic_offering_id = e.academic_offering_id AND o.is_active
        WHERE e.academic_offering_id = ANY (p_offerings)
          AND NOT EXISTS (SELECT 1 FROM holidays h WHERE h.day = w.day)
          AND (p_teacher IS NULL OR EXISTS (
              SELECT 1 FROM public.teaching_assignments t
              WHERE t.academic_offering_id = e.academic_offering_id AND t.faculty_user_id = p_teacher
                AND t.status = 'active' AND daterange(t.starts_on, t.planned_end_on, '[]') @> w.day))
    ), classes AS (
        SELECT r.day, min(r.starts_at) AS starts_at, jsonb_build_object('academic_offering_id', r.academic_offering_id,
                'subject_code', cs.subject_code, 'subject_name', cs.subject_name,
                'section_name', s.name, 'batch_name', b.name, 'room', r.room, 'for_group', r.for_group,
                'period_ids', jsonb_agg(r.period_id ORDER BY r.starts_at),
                'period_names', jsonb_agg(r.name ORDER BY r.starts_at),
                'starts_at', to_char(min(r.starts_at), 'HH24:MI'), 'ends_at', to_char(max(r.ends_at), 'HH24:MI'),
                'teacher_names', public.class_timetable_teachers(
                    r.academic_offering_id, daterange(r.day, r.day, '[]'))) AS class
        FROM periods r
        JOIN public.academic_offerings o ON o.academic_offering_id = r.academic_offering_id
        JOIN public.curriculum_subjects cs ON cs.curriculum_subject_id = o.curriculum_subject_id
        JOIN public.academic_sections s ON s.academic_section_id = o.academic_section_id
        JOIN public.admission_cohorts b ON b.admission_cohort_id = s.admission_cohort_id
        GROUP BY r.day, r.academic_offering_id, r.room, r.for_group, r.run, cs.subject_code, cs.subject_name, s.name, b.name
    )
    SELECT public.college_schedule_json(p_tenant) - 'schedule_version' || jsonb_build_object(
        'institution_id', p_tenant,
        'has_timetable', EXISTS (SELECT 1 FROM published s, week w WHERE s.days @> w.day),
        -- When a published timetable has not begun by the end of this week.
        'next_starts_on', (SELECT min(lower(s.days)) FROM published s WHERE lower(s.days) > (SELECT max(w.day) FROM week w)),
        'days', (
            SELECT jsonb_agg(jsonb_build_object('day', w.day, 'weekday', w.weekday, 'holiday', h.name,
                'is_working_day', w.weekday = ANY (COALESCE(c.working_days, '{}')),
                'classes', COALESCE((
                    SELECT jsonb_agg(k.class ORDER BY k.starts_at, k.class ->> 'subject_code', k.class ->> 'section_name',
                                                 k.class ->> 'academic_offering_id')
                    FROM classes k WHERE k.day = w.day), '[]'::jsonb)) ORDER BY w.day)
            FROM week w LEFT JOIN holidays h ON h.day = w.day
            LEFT JOIN public.college_schedules c ON c.institution_id = p_tenant));
$$;

-- The classes a Faculty member teaches in the week of a day, or in this week.
CREATE FUNCTION public.read_my_teaching_timetable(p_actor uuid, p_tenant uuid, p_day date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM public.my_class_actor(p_actor, p_tenant);
    RETURN public.class_timetable_week(p_tenant, COALESCE(p_day, public.college_today(p_tenant)), ARRAY(
        SELECT t.academic_offering_id FROM public.teaching_assignments t
        WHERE t.institution_id = p_tenant AND t.faculty_user_id = p_actor AND t.status = 'active'), p_actor);
END;
$$;

-- The classes of the subjects a student registered for. Someone who is in a section but
-- has not registered yet has none, and is told so.
CREATE FUNCTION public.read_my_timetable(p_actor uuid, p_tenant uuid, p_day date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    v_student uuid := public.assert_semester_registration_student(p_actor, p_tenant, 'read');
    v_today date := public.college_today(p_tenant);
BEGIN
    RETURN public.class_timetable_week(p_tenant, COALESCE(p_day, v_today), ARRAY(
        SELECT e.academic_offering_id FROM public.student_offering_enrollments e
        JOIN public.student_semester_registrations reg ON reg.semester_registration_id = e.semester_registration_id
        WHERE reg.student_id = v_student AND reg.institution_id = p_tenant AND reg.status = 'registered'))
        || jsonb_build_object('needs_registration', EXISTS (
            SELECT 1 FROM public.student_semester_registrations reg
            JOIN public.semesters t ON t.semester_id = reg.semester_id
            WHERE reg.student_id = v_student AND reg.institution_id = p_tenant AND reg.status = 'assigned'
              AND t.end_date >= v_today));
END;
$$;

REVOKE ALL ON FUNCTION public.class_timetable_week(uuid, date, uuid[], uuid),
    public.read_my_teaching_timetable(uuid, uuid, date), public.read_my_timetable(uuid, uuid, date)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.read_my_teaching_timetable(uuid, uuid, date), public.read_my_timetable(uuid, uuid, date)
    TO service_role;

COMMIT;
