-- A Faculty member's own current responsibilities, for their profile page: Head
-- of Department, Class In-Charge and Subject Coordinator.
--
-- These are dated appointments, not roles, and member_responsibilities is closed
-- to every API role. The administrator's read lists everyone's appointments; this
-- one returns only the caller's own, only while they count, and changes nothing.
-- A headed department is listed exactly when transfer_hod_departments grants its
-- authority. A section carries the same labels as My Classes.
BEGIN;

CREATE FUNCTION public.read_my_responsibilities(p_actor uuid, p_tenant uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM public.my_class_actor(p_actor, p_tenant);
    RETURN COALESCE((
        SELECT jsonb_agg(to_jsonb(r) - 'position' ORDER BY r.position, r.target_name, r.starts_on)
        FROM (
            SELECT 1 AS position, 'head_of_department' AS responsibility,
                   d.code AS target_code, d.name AS target_name, NULL::jsonb AS section,
                   h.starts_on, h.planned_end_on
            FROM public.department_heads h
            JOIN public.departments d ON d.department_id = h.department_id
            WHERE h.institution_id = p_tenant AND h.faculty_user_id = p_actor
              AND public.department_head_in_effect(h.ended_at, h.planned_end_on)
              AND d.department_id = ANY (public.transfer_hod_departments(p_actor, p_tenant))
            UNION ALL
            SELECT 2, m.responsibility, s.code, s.name,
                   public.my_class_section_label(s.academic_section_id), m.starts_on, m.planned_end_on
            FROM public.member_responsibilities m
            JOIN public.academic_sections s ON s.academic_section_id = m.academic_section_id AND s.is_active
            WHERE m.institution_id = p_tenant AND m.faculty_user_id = p_actor
              AND public.department_head_in_effect(m.ended_at, m.planned_end_on)
            UNION ALL
            SELECT 3, m.responsibility, c.code, c.name, NULL, m.starts_on, m.planned_end_on
            FROM public.member_responsibilities m
            JOIN public.courses c ON c.course_id = m.course_id AND c.is_active
            WHERE m.institution_id = p_tenant AND m.faculty_user_id = p_actor
              AND public.department_head_in_effect(m.ended_at, m.planned_end_on)
        ) r
    ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.read_my_responsibilities(uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.read_my_responsibilities(uuid, uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
