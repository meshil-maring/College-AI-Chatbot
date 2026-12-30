-- Class timetables, part 1: the records, the college's own date, and who may open or
-- change a section's timetable.
--
-- Rules the owner chose on 2026-12-30:
--   * a section has one weekly timetable, which repeats from its start date to the end
--     of the section's term, or until a later timetable takes over;
--   * period times and working days are set once for the whole college, and a holiday
--     has no classes;
--   * an administrator with Academic Setup access makes any timetable and a Head of
--     Department those of their own department's sections. Teachers and Class
--     In-Charges only view;
--   * the teacher of a class comes from the approved teaching assignment;
--   * a draft is seen only by those who may change it, until it is published;
--   * clashes are checked before publishing (20261231020000);
--   * attendance never depends on a timetable, and the AI Assistant never reads one.
--
-- These tables are closed to every API role. The functions in 20261231010000 to
-- 20261231040000 are the only way in.
BEGIN;

CREATE TABLE public.college_schedules (
    institution_id uuid PRIMARY KEY REFERENCES public.institutions(institution_id),
    -- Decides which day it is in the college.
    time_zone text NOT NULL CHECK (length(time_zone) BETWEEN 1 AND 64),
    -- 1 is Monday and 7 is Sunday.
    working_days smallint[] NOT NULL CHECK (
        cardinality(working_days) BETWEEN 1 AND 7 AND working_days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[]),
    -- Goes up with every change, so nobody saves over times they have not seen.
    version integer NOT NULL DEFAULT 1,
    changed_by uuid NOT NULL REFERENCES public.users(id),
    changed_at timestamptz NOT NULL DEFAULT now()
);

-- The parts of a college day, in order. A period that is taken out keeps its row,
-- without a place in the day, for the timetables that once used it.
CREATE TABLE public.college_periods (
    period_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id uuid NOT NULL REFERENCES public.institutions(institution_id),
    name text NOT NULL CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 40),
    starts_at time NOT NULL,
    ends_at time NOT NULL,
    is_break boolean NOT NULL DEFAULT false,
    place smallint CHECK (place > 0),
    UNIQUE (period_id, institution_id),
    CONSTRAINT college_periods_order CHECK (starts_at < ends_at)
);
CREATE INDEX college_periods_institution ON public.college_periods (institution_id, place);

CREATE TABLE public.college_holidays (
    holiday_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id uuid NOT NULL REFERENCES public.institutions(institution_id),
    name text NOT NULL CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 80),
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    added_by uuid NOT NULL REFERENCES public.users(id),
    added_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (institution_id, starts_on, ends_on, name),
    CONSTRAINT college_holidays_order CHECK (ends_on BETWEEN starts_on AND starts_on + 120)
);

CREATE TABLE public.class_timetables (
    timetable_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id uuid NOT NULL REFERENCES public.institutions(institution_id),
    academic_section_id uuid NOT NULL,
    starts_on date NOT NULL,
    -- Counted for the whole section, so a new draft is never taken for an old one.
    version integer NOT NULL CHECK (version > 0),
    changed_by uuid NOT NULL REFERENCES public.users(id),
    changed_at timestamptz NOT NULL DEFAULT now(),
    published_by uuid REFERENCES public.users(id),
    published_at timestamptz,
    -- A discarded draft, or a published one withdrawn or replaced from its first day.
    -- The record is kept.
    removed_by uuid REFERENCES public.users(id),
    removed_at timestamptz,
    UNIQUE (timetable_id, institution_id),
    UNIQUE (academic_section_id, version),
    FOREIGN KEY (academic_section_id, institution_id)
        REFERENCES public.academic_sections(academic_section_id, institution_id) ON DELETE RESTRICT,
    CONSTRAINT class_timetables_publish_pair CHECK ((published_at IS NULL) = (published_by IS NULL)),
    CONSTRAINT class_timetables_removal_pair CHECK ((removed_at IS NULL) = (removed_by IS NULL))
);
CREATE UNIQUE INDEX class_timetables_one_draft
    ON public.class_timetables (academic_section_id) WHERE published_at IS NULL AND removed_at IS NULL;
CREATE UNIQUE INDEX class_timetables_one_per_start
    ON public.class_timetables (academic_section_id, starts_on) WHERE published_at IS NOT NULL AND removed_at IS NULL;

-- One subject in one period of a week. A longer class has a row for each period.
CREATE TABLE public.class_timetable_entries (
    timetable_id uuid NOT NULL,
    weekday smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),
    period_id uuid NOT NULL,
    academic_offering_id uuid NOT NULL,
    institution_id uuid NOT NULL,
    room text CHECK (room = btrim(room) AND length(room) BETWEEN 1 AND 60),
    -- Only a part of the section has this class, as when it is split for a practical.
    for_group boolean NOT NULL DEFAULT false,
    PRIMARY KEY (timetable_id, weekday, period_id, academic_offering_id),
    FOREIGN KEY (timetable_id, institution_id)
        REFERENCES public.class_timetables(timetable_id, institution_id) ON DELETE RESTRICT,
    FOREIGN KEY (period_id, institution_id)
        REFERENCES public.college_periods(period_id, institution_id) ON DELETE RESTRICT,
    FOREIGN KEY (academic_offering_id, institution_id)
        REFERENCES public.academic_offerings(academic_offering_id, institution_id) ON DELETE RESTRICT
);
CREATE INDEX class_timetable_entries_offering ON public.class_timetable_entries (academic_offering_id);

ALTER TABLE public.college_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.college_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.college_holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_timetables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_timetable_entries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.college_schedules, public.college_periods, public.college_holidays,
    public.class_timetables, public.class_timetable_entries FROM PUBLIC, anon, authenticated, service_role;

-- The college's time zone; India until an administrator sets another.
CREATE FUNCTION public.college_time_zone(p_tenant uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT COALESCE((SELECT c.time_zone FROM public.college_schedules c WHERE c.institution_id = p_tenant), 'Asia/Kolkata');
$$;

-- The day it is in the college. Other features still count days in UTC.
CREATE FUNCTION public.college_today(p_tenant uuid)
RETURNS date LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT (now() AT TIME ZONE public.college_time_zone(p_tenant))::date;
$$;

-- The days each timetable covers: from its start to the day before the next published
-- one, within the term as it is dated now. A draft reaches to the end of the term.
CREATE FUNCTION public.class_timetable_spans(p_tenant uuid, p_section uuid DEFAULT NULL)
RETURNS TABLE (timetable_id uuid, academic_section_id uuid, is_draft boolean, days daterange)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT v.timetable_id, v.academic_section_id, v.is_draft, daterange(v.first_day, v.last_day, '[]') FROM (
        SELECT t.timetable_id, t.academic_section_id, t.published_at IS NULL AS is_draft,
               GREATEST(t.starts_on, term.start_date) AS first_day,
               LEAST(term.end_date, lead(t.starts_on) OVER (
                   PARTITION BY t.academic_section_id, t.published_at IS NULL ORDER BY t.starts_on) - 1) AS last_day
        FROM public.class_timetables t
        JOIN public.academic_sections s ON s.academic_section_id = t.academic_section_id AND s.is_active
        JOIN public.semesters term ON term.semester_id = s.semester_id
        WHERE t.institution_id = p_tenant AND t.removed_at IS NULL
          AND (p_section IS NULL OR t.academic_section_id = p_section)) v
    WHERE v.first_day <= v.last_day;
$$;

-- Who makes timetables: an administrator with Academic Setup access, or a current Head
-- of Department. Anyone else is refused.
CREATE FUNCTION public.class_timetable_maker(p_actor uuid, p_tenant uuid, OUT is_admin boolean, OUT heads uuid[])
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role' THEN
        RAISE EXCEPTION 'Service role required' USING ERRCODE = '42501';
    END IF;
    is_admin := p_actor = ANY (public.institution_admin_ids(p_tenant))
        AND public.institution_admin_access_allows(p_actor, p_tenant, 'courses.manage')
        AND EXISTS (SELECT 1 FROM public.institutions i
                    WHERE i.institution_id = p_tenant AND i.is_active AND i.status = 'active');
    heads := public.transfer_hod_departments(p_actor, p_tenant);
    IF NOT is_admin AND cardinality(heads) = 0 THEN
        RAISE EXCEPTION 'Only administrators and Heads of Department make timetables' USING ERRCODE = '42501';
    END IF;
END;
$$;

-- The caller's place in one section's timetable, and its term. A section they may not
-- open is reported as not found. A Class In-Charge opens it without changing it.
CREATE FUNCTION public.class_timetable_access(p_actor uuid, p_tenant uuid, p_section uuid,
    OUT can_change boolean, OUT today date, OUT term_starts_on date, OUT term_ends_on date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_admin boolean := false;
BEGIN
    BEGIN
        SELECT m.is_admin INTO v_admin FROM public.class_timetable_maker(p_actor, p_tenant) m;
    EXCEPTION WHEN insufficient_privilege THEN
        v_admin := false;
    END;
    IF v_admin THEN
        can_change := true;
    ELSE
        PERFORM public.my_class_actor(p_actor, p_tenant);
        SELECT a.is_head INTO can_change FROM public.my_class_sections(p_actor, p_tenant, p_section) a;
    END IF;
    SELECT t.start_date, t.end_date INTO term_starts_on, term_ends_on
    FROM public.academic_sections s JOIN public.semesters t ON t.semester_id = s.semester_id
    WHERE s.academic_section_id = p_section AND s.institution_id = p_tenant AND s.is_active;
    IF NOT FOUND OR can_change IS NULL THEN
        RAISE EXCEPTION 'Section not found' USING ERRCODE = 'P0002';
    END IF;
    today := public.college_today(p_tenant);
END;
$$;

REVOKE ALL ON FUNCTION public.college_time_zone(uuid), public.college_today(uuid),
    public.class_timetable_spans(uuid, uuid), public.class_timetable_maker(uuid, uuid),
    public.class_timetable_access(uuid, uuid, uuid)
    FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
