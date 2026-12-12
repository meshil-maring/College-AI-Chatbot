-- My Classes, part 1: which classes a Faculty member may open.
--
-- A subject class opens for the Faculty member who teaches it now, for the Class
-- In-Charge of its section, and for a current Head of the department that owns
-- the subject or runs the section's program. A whole section opens for its Class
-- In-Charge and for a Head of the program's department. Authority is derived on
-- every read, so access follows the records at once.
--
-- teaching_assignments and member_responsibilities stay closed to every API role;
-- the reads in 20261212010000_my_class_reads.sql are the only way in.
BEGIN;

-- Only the backend asks, and only for an active Faculty member of the tenant.
CREATE FUNCTION public.my_class_actor(p_actor uuid, p_tenant uuid)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role' THEN
        RAISE EXCEPTION 'Service role required' USING ERRCODE = '42501';
    END IF;
    IF NOT public.transfer_is_active_faculty(p_actor, p_tenant) THEN
        RAISE EXCEPTION 'Only active faculty members have classes' USING ERRCODE = '42501';
    END IF;
END;
$$;

-- An approved assignment counts from its start date through its planned end.
CREATE FUNCTION public.teaching_in_effect(p_status text, p_starts_on date, p_planned_end_on date)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT p_status = 'active' AND p_starts_on <= public.department_head_today()
       AND public.department_head_in_effect(NULL, p_planned_end_on);
$$;

-- Active sections the Faculty member may open as a whole, and why.
CREATE FUNCTION public.my_class_sections(p_actor uuid, p_tenant uuid, p_section uuid DEFAULT NULL)
RETURNS TABLE (academic_section_id uuid, is_in_charge boolean, is_head boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    WITH heads AS MATERIALIZED (
        SELECT public.transfer_hod_departments(p_actor, p_tenant) AS department_ids
    ), in_charge AS MATERIALIZED (
        SELECT m.academic_section_id FROM public.member_responsibilities m
        WHERE m.institution_id = p_tenant AND m.faculty_user_id = p_actor
          AND m.responsibility = 'class_in_charge'
          AND public.department_head_in_effect(m.ended_at, m.planned_end_on)
    )
    SELECT s.academic_section_id, ic.academic_section_id IS NOT NULL, p.department_id = ANY (h.department_ids)
    FROM public.academic_sections s
    JOIN public.admission_cohorts b ON b.admission_cohort_id = s.admission_cohort_id
    JOIN public.programs p ON p.program_id = b.program_id
    CROSS JOIN heads h
    LEFT JOIN in_charge ic ON ic.academic_section_id = s.academic_section_id
    WHERE s.institution_id = p_tenant AND s.is_active
      AND (p_section IS NULL OR s.academic_section_id = p_section)
      AND (ic.academic_section_id IS NOT NULL OR p.department_id = ANY (h.department_ids));
$$;

-- Active subject classes the Faculty member may open, and why.
CREATE FUNCTION public.my_class_offerings(p_actor uuid, p_tenant uuid, p_offering uuid DEFAULT NULL)
RETURNS TABLE (academic_offering_id uuid, academic_section_id uuid, is_teacher boolean,
    is_in_charge boolean, is_head boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    WITH heads AS MATERIALIZED (
        SELECT public.transfer_hod_departments(p_actor, p_tenant) AS department_ids
    ), taught AS MATERIALIZED (
        SELECT t.academic_offering_id FROM public.teaching_assignments t
        WHERE t.institution_id = p_tenant AND t.faculty_user_id = p_actor
          AND public.teaching_in_effect(t.status, t.starts_on, t.planned_end_on)
    ), access AS (
        SELECT o.academic_offering_id, o.academic_section_id,
               t.academic_offering_id IS NOT NULL AS is_teacher,
               COALESCE(s.is_in_charge, false) AS is_in_charge,
               COALESCE(s.is_head, false) OR c.department_id = ANY (h.department_ids) AS is_head
        FROM public.academic_offerings o
        JOIN public.curriculum_subjects cs ON cs.curriculum_subject_id = o.curriculum_subject_id
        JOIN public.courses c ON c.course_id = cs.course_id
        CROSS JOIN heads h
        LEFT JOIN taught t ON t.academic_offering_id = o.academic_offering_id
        LEFT JOIN public.my_class_sections(p_actor, p_tenant) s ON s.academic_section_id = o.academic_section_id
        WHERE o.institution_id = p_tenant AND o.is_active
          AND (p_offering IS NULL OR o.academic_offering_id = p_offering)
    )
    SELECT a.* FROM access a WHERE a.is_teacher OR a.is_in_charge OR a.is_head;
$$;

REVOKE ALL ON FUNCTION public.my_class_actor(uuid, uuid), public.teaching_in_effect(text, date, date),
    public.my_class_sections(uuid, uuid, uuid), public.my_class_offerings(uuid, uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
