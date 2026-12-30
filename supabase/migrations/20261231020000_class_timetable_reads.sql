-- Class timetables, part 3: what does not fit together, and what the people who make
-- timetables read. 20261231000000_class_timetables.sql holds the rules. These functions
-- only read, and look only at today and later.
--
-- A teacher may be assigned after a timetable is published, so published ones are
-- checked again on every read. A clash found then is shown and blocks nothing.
BEGIN;

-- The first day a weekday falls on within a range of days; empty when it does not.
CREATE FUNCTION public.class_timetable_first_day(p_days daterange, p_weekday integer)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT CASE WHEN d.day <@ p_days THEN d.day END
    FROM (SELECT lower(p_days) + (p_weekday - extract(isodow FROM lower(p_days))::integer + 7) % 7) d(day);
$$;

-- What does not fit in one timetable, or in all of them. It is compared with itself and
-- with the published timetables of other sections, never with another section's draft.
--   unavailable  a subject the section no longer has, or a period or day without classes
--   section      two subjects at once, unless both are optional or for a part of the section
--   teacher      a teacher in two places, unless it is one combined class: the same
--                catalogue subject in the same room
--   room         a room in use twice; it only warns
--   students     students who take both of two optional subjects at once; it only warns
CREATE FUNCTION public.class_timetable_clashes(p_tenant uuid, p_timetable uuid DEFAULT NULL)
RETURNS TABLE (timetable_id uuid, kind text, blocks boolean, weekday smallint, period_id uuid,
    academic_offering_id uuid, other_offering_id uuid, faculty_user_id uuid, room text, student_count bigint, first_day date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    -- isempty() rather than &&: the planner takes && for a rare match, and then compares
    -- every class of the college with every other.
    WITH later AS MATERIALIZED (
        SELECT s.timetable_id, s.academic_section_id, s.is_draft, s.days * t.days AS days
        FROM public.class_timetable_spans(p_tenant) s, (SELECT daterange(public.college_today(p_tenant), NULL)) t(days)
        WHERE NOT isempty(s.days * t.days)
    ), entries AS MATERIALIZED (
        SELECT s.timetable_id, s.academic_section_id, s.is_draft, s.days,
               e.weekday, e.period_id, e.academic_offering_id, e.room, lower(e.room) AS room_key, cs.course_id, e.for_group,
               cs.is_required AND NOT e.for_group AS is_whole_section,
               o.is_active AND p.place IS NOT NULL AND NOT p.is_break AND e.weekday = ANY (c.working_days) AS is_available
        FROM later s
        JOIN public.class_timetable_entries e ON e.timetable_id = s.timetable_id
        JOIN public.academic_offerings o ON o.academic_offering_id = e.academic_offering_id
        JOIN public.curriculum_subjects cs ON cs.curriculum_subject_id = o.curriculum_subject_id
        JOIN public.college_periods p ON p.period_id = e.period_id
        JOIN public.college_schedules c ON c.institution_id = p_tenant
    ), taught AS MATERIALIZED (
        SELECT e.*, t.faculty_user_id, e.days * daterange(t.starts_on, t.planned_end_on, '[]') AS taught_days
        FROM entries e JOIN public.teaching_assignments t
            ON t.academic_offering_id = e.academic_offering_id AND t.status = 'active'
    ), together AS (
        SELECT m.timetable_id, m.weekday, m.period_id, m.academic_offering_id, m.days,
               o.academic_offering_id AS other_offering_id, m.is_whole_section OR o.is_whole_section AS needs_whole_section,
               m.for_group OR o.for_group AS is_split
        FROM entries m JOIN entries o ON o.timetable_id = m.timetable_id AND o.weekday = m.weekday
            AND o.period_id = m.period_id AND o.academic_offering_id > m.academic_offering_id
        WHERE p_timetable IS NULL OR m.timetable_id = p_timetable
    )
    SELECT e.timetable_id, 'unavailable', true, e.weekday, e.period_id, e.academic_offering_id,
           NULL::uuid, NULL::uuid, e.room, NULL::bigint, public.class_timetable_first_day(e.days, e.weekday)
    FROM entries e WHERE NOT e.is_available AND (p_timetable IS NULL OR e.timetable_id = p_timetable)
    UNION ALL
    SELECT p.timetable_id, 'section', true, p.weekday, p.period_id, p.academic_offering_id,
           p.other_offering_id, NULL, NULL, NULL, public.class_timetable_first_day(p.days, p.weekday)
    FROM together p WHERE p.needs_whole_section
    UNION ALL
    SELECT m.timetable_id, 'teacher', true, m.weekday, m.period_id, m.academic_offering_id,
           o.academic_offering_id, m.faculty_user_id, NULL, NULL, d.first_day
    FROM taught m
    JOIN taught o ON o.weekday = m.weekday AND o.period_id = m.period_id AND o.faculty_user_id = m.faculty_user_id
        -- Two subjects of one timetable are one pair, not two.
        AND CASE WHEN o.timetable_id = m.timetable_id THEN o.academic_offering_id > m.academic_offering_id
                 ELSE NOT o.is_draft AND o.academic_section_id <> m.academic_section_id END
    CROSS JOIN LATERAL public.class_timetable_first_day(m.taught_days * o.taught_days, m.weekday) d(first_day)
    WHERE (p_timetable IS NULL OR m.timetable_id = p_timetable) AND d.first_day IS NOT NULL
      AND (o.course_id = m.course_id AND o.room_key = m.room_key) IS NOT TRUE
    UNION ALL
    SELECT m.timetable_id, 'room', false, m.weekday, m.period_id, m.academic_offering_id,
           o.academic_offering_id, NULL, m.room, NULL, d.first_day
    FROM entries m
    JOIN entries o ON o.weekday = m.weekday AND o.period_id = m.period_id AND o.room_key = m.room_key AND o.course_id <> m.course_id
        AND CASE WHEN o.timetable_id = m.timetable_id THEN o.academic_offering_id > m.academic_offering_id
                 ELSE NOT o.is_draft AND o.academic_section_id <> m.academic_section_id END
    CROSS JOIN LATERAL public.class_timetable_first_day(m.days * o.days, m.weekday) d(first_day)
    WHERE (p_timetable IS NULL OR m.timetable_id = p_timetable) AND d.first_day IS NOT NULL
    UNION ALL
    SELECT p.timetable_id, 'students', false, p.weekday, p.period_id, p.academic_offering_id,
           p.other_offering_id, NULL, NULL, n.students, public.class_timetable_first_day(p.days, p.weekday)
    FROM together p CROSS JOIN LATERAL (
        SELECT count(*) FROM public.class_attendance_roster(p_tenant, p.academic_offering_id) x
        JOIN public.class_attendance_roster(p_tenant, p.other_offering_id) y ON y.student_id = x.student_id) n(students)
    WHERE NOT p.needs_whole_section AND NOT p.is_split AND n.students > 0;
$$;

-- The same, with names, for the page: what stops publishing comes first.
CREATE FUNCTION public.class_timetable_clashes_json(p_tenant uuid, p_timetable uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT COALESCE(jsonb_agg(jsonb_build_object('kind', c.kind, 'blocks', c.blocks, 'weekday', c.weekday,
        'period_id', c.period_id, 'academic_offering_id', c.academic_offering_id, 'room', c.room,
        'teacher_name', public.teaching_person(c.faculty_user_id), 'student_count', c.student_count,
        'first_day', c.first_day, 'other', CASE WHEN o.academic_offering_id IS NOT NULL THEN jsonb_build_object(
            'academic_offering_id', o.academic_offering_id, 'subject_code', cs.subject_code,
            'subject_name', cs.subject_name, 'section_name', s.name, 'batch_name', b.name) END)
        ORDER BY c.blocks DESC, c.weekday, p.starts_at, c.kind, c.academic_offering_id, c.other_offering_id), '[]'::jsonb)
    FROM public.class_timetable_clashes(p_tenant, p_timetable) c
    JOIN public.college_periods p ON p.period_id = c.period_id
    LEFT JOIN public.academic_offerings o ON o.academic_offering_id = c.other_offering_id
    LEFT JOIN public.curriculum_subjects cs ON cs.curriculum_subject_id = o.curriculum_subject_id
    LEFT JOIN public.academic_sections s ON s.academic_section_id = o.academic_section_id
    LEFT JOIN public.admission_cohorts b ON b.admission_cohort_id = s.admission_cohort_id;
$$;

-- Who teaches a subject class on any of these days.
CREATE FUNCTION public.class_timetable_teachers(p_offering uuid, p_days daterange)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT COALESCE(jsonb_agg(DISTINCT public.teaching_person(t.faculty_user_id)), '[]'::jsonb)
    FROM public.teaching_assignments t
    WHERE t.academic_offering_id = p_offering AND t.status = 'active'
      AND daterange(t.starts_on, t.planned_end_on, '[]') && p_days;
$$;

-- One section: the college day, its subjects, and the timetables from today on. Its
-- Class In-Charge sees the published ones without the clashes.
CREATE FUNCTION public.read_class_timetable(p_actor uuid, p_tenant uuid, p_section uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_access record; v_timetables jsonb;
BEGIN
    SELECT * INTO v_access FROM public.class_timetable_access(p_actor, p_tenant, p_section);
    SELECT COALESCE(jsonb_agg(jsonb_build_object('timetable_id', t.timetable_id,
        'status', CASE WHEN t.published_at IS NULL THEN 'draft' WHEN s.days @> v_access.today THEN 'current' ELSE 'upcoming' END,
        'starts_on', t.starts_on, 'ends_on', upper(s.days) - 1,
        'changed_by_name', public.teaching_person(t.changed_by), 'changed_at', t.changed_at,
        'published_by_name', public.teaching_person(t.published_by), 'published_at', t.published_at,
        'entries', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('weekday', e.weekday, 'period_id', e.period_id,
                'academic_offering_id', e.academic_offering_id, 'room', e.room, 'for_group', e.for_group)
                ORDER BY e.weekday, p.starts_at, e.academic_offering_id)
            FROM public.class_timetable_entries e JOIN public.college_periods p ON p.period_id = e.period_id
            WHERE e.timetable_id = t.timetable_id), '[]'::jsonb),
        'clashes', CASE WHEN v_access.can_change
            THEN public.class_timetable_clashes_json(p_tenant, t.timetable_id) ELSE '[]'::jsonb END)
        ORDER BY t.published_at IS NULL, t.starts_on), '[]'::jsonb) INTO v_timetables
    FROM public.class_timetables t
    LEFT JOIN public.class_timetable_spans(p_tenant, p_section) s ON s.timetable_id = t.timetable_id
    WHERE t.academic_section_id = p_section AND t.institution_id = p_tenant AND t.removed_at IS NULL
      AND CASE WHEN t.published_at IS NULL THEN v_access.can_change ELSE s.days && daterange(v_access.today, NULL) END;
    RETURN public.my_class_section_label(p_section) || public.college_schedule_json(p_tenant) || jsonb_build_object(
        'institution_id', p_tenant, 'can_change', v_access.can_change,
        'version', COALESCE((SELECT max(t.version) FROM public.class_timetables t WHERE t.academic_section_id = p_section), 0),
        'timetables', v_timetables,
        'subjects', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('academic_offering_id', o.academic_offering_id,
                'subject_code', cs.subject_code, 'subject_name', cs.subject_name, 'is_required', cs.is_required,
                'is_active', o.is_active, 'teacher_names', public.class_timetable_teachers(o.academic_offering_id,
                    daterange(v_access.today, GREATEST(v_access.today, v_access.term_ends_on), '[]')))
                ORDER BY cs.subject_code, o.academic_offering_id)
            FROM public.academic_offerings o
            JOIN public.curriculum_subjects cs ON cs.curriculum_subject_id = o.curriculum_subject_id
            WHERE o.academic_section_id = p_section AND o.institution_id = p_tenant AND (o.is_active OR jsonb_path_exists(
                v_timetables, '$[*].entries[*].academic_offering_id ? (@ == $id)', jsonb_build_object('id', o.academic_offering_id)))
        ), '[]'::jsonb));
END;
$$;

-- The sections the caller makes timetables for, in terms that have not ended.
CREATE FUNCTION public.read_class_timetables(p_actor uuid, p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_maker record; v_today date := public.college_today(p_tenant);
BEGIN
    SELECT * INTO v_maker FROM public.class_timetable_maker(p_actor, p_tenant);
    RETURN public.college_schedule_json(p_tenant) || jsonb_build_object('institution_id', p_tenant,
        'is_admin', v_maker.is_admin, 'sections', COALESCE((
        WITH clashes AS MATERIALIZED (
            SELECT c.timetable_id, count(*) AS clash_count FROM public.class_timetable_clashes(p_tenant) c
            WHERE c.blocks GROUP BY c.timetable_id
        ), listed AS (
            SELECT public.my_class_section_label(s.academic_section_id) || jsonb_build_object(
                'department_name', d.name, 'has_draft', EXISTS (
                    SELECT 1 FROM public.class_timetables t WHERE t.academic_section_id = s.academic_section_id
                      AND t.published_at IS NULL AND t.removed_at IS NULL),
                'published_from', n.published_from, 'clash_count', n.clash_count) AS label
            FROM public.academic_sections s
            JOIN public.semesters term ON term.semester_id = s.semester_id AND term.end_date >= v_today
            JOIN public.admission_cohorts b ON b.admission_cohort_id = s.admission_cohort_id
            JOIN public.programs p ON p.program_id = b.program_id
            JOIN public.departments d ON d.department_id = p.department_id
            CROSS JOIN LATERAL (
                SELECT min(lower(x.days)) AS published_from, COALESCE(sum(c.clash_count), 0) AS clash_count
                FROM public.class_timetable_spans(p_tenant, s.academic_section_id) x
                LEFT JOIN clashes c ON c.timetable_id = x.timetable_id
                WHERE NOT x.is_draft AND x.days && daterange(v_today, NULL)) n
            WHERE s.institution_id = p_tenant AND s.is_active
              AND (v_maker.is_admin OR p.department_id = ANY (v_maker.heads))
        ) SELECT jsonb_agg(l.label ORDER BY public.my_class_sort(l.label)) FROM listed l), '[]'::jsonb));
END;
$$;

REVOKE ALL ON FUNCTION public.class_timetable_first_day(daterange, integer),
    public.class_timetable_clashes(uuid, uuid), public.class_timetable_clashes_json(uuid, uuid),
    public.class_timetable_teachers(uuid, daterange), public.read_class_timetable(uuid, uuid, uuid),
    public.read_class_timetables(uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.read_class_timetable(uuid, uuid, uuid), public.read_class_timetables(uuid, uuid)
    TO service_role;

COMMIT;
