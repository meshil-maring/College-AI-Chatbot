"""Static checks on the class timetable migrations; who may make one, what clashes and what
each day shows are covered by supabase/tests/database/ (college_schedule, class_timetables
and class_timetable_weeks)."""

import re
from pathlib import Path


MIGRATIONS = Path(__file__).resolve().parents[4] / "supabase/migrations"
RECORDS, SCHEDULE, READS, WEEKS, COMMANDS = ALL = tuple(
    (MIGRATIONS / f"202612310{part}0000_{name}.sql").read_text(encoding="utf-8") for part, name in enumerate((
        "class_timetables", "college_schedule", "class_timetable_reads", "class_timetable_weeks",
        "class_timetable_commands")))
EVERYTHING = "".join(ALL)
TABLES = {"college_schedules", "college_periods", "college_holidays", "class_timetables", "class_timetable_entries"}
# Only arithmetic on its own arguments.
PURE = {"class_timetable_first_day"}
READ = {
    "read_college_schedule", "read_class_timetable", "read_class_timetables", "read_my_teaching_timetable",
    "read_my_timetable",
}
DAY_CHANGE = {"save_college_schedule", "add_college_holiday", "remove_college_holiday"}
CHANGE = {"save_class_timetable", "publish_class_timetable", "remove_class_timetable"}
WRITES = r"\b(INSERT INTO|UPDATE public|DELETE FROM|TRUNCATE)\b"


def functions(sql):
    """Each function's name with its whole definition."""
    return dict(re.findall(r"CREATE FUNCTION public\.(\w+)(\(.*?\$\$;)", sql, re.S))


def named(sql, opening, closing):
    found = re.search(rf"{opening}\s((?:(?!;).)*?)\s+{closing}", sql, re.S)
    return set(re.findall(r"public\.(\w+)", found.group(1))) if found else set()


def test_the_tables_are_closed_to_every_api_role():
    assert set(re.findall(r"CREATE TABLE public\.(\w+)", EVERYTHING)) == TABLES
    assert set(re.findall(r"ALTER TABLE public\.(\w+) ENABLE ROW LEVEL SECURITY;", RECORDS)) == TABLES
    assert named(RECORDS, "REVOKE ALL ON TABLE", "FROM PUBLIC, anon, authenticated, service_role;") == TABLES
    assert not re.search(r"\b(CREATE POLICY|GRANT [^;]* ON TABLE)\b", EVERYTHING)


def test_functions_reading_tables_are_definer_with_an_empty_search_path():
    for name, definition in functions(EVERYTHING).items():
        assert "SET search_path = ''" in definition, name
        assert ("SECURITY DEFINER SET search_path = ''" in definition) == (name not in PURE), name


def test_only_the_reads_and_commands_are_granted_and_every_function_is_revoked_first():
    granted = [named(sql, "GRANT EXECUTE ON FUNCTION", "TO service_role;") for sql in ALL]
    assert granted[0] == set()
    assert set().union(*granted) == READ | DAY_CHANGE | CHANGE
    for sql in ALL:
        assert named(sql, "REVOKE ALL ON FUNCTION", "FROM PUBLIC, anon, authenticated, service_role;") == set(functions(sql))


def test_reads_never_write_and_every_command_is_logged():
    for name, definition in {**functions(RECORDS), **functions(READS), **functions(WEEKS)}.items():
        assert not re.search(WRITES, definition), name
    assert not re.search(WRITES, functions(SCHEDULE)["read_college_schedule"])
    for name in DAY_CHANGE:
        assert "PERFORM public.college_schedule_log(" in functions(SCHEDULE)[name], name
    for name in CHANGE:
        assert "PERFORM public.class_timetable_log(" in functions(COMMANDS)[name], name


def test_the_caller_is_checked_before_anything_is_read_or_written():
    first = {name: definition.split("\nBEGIN", 1)[-1].split(";", 1)[0] for name, definition in functions(EVERYTHING).items()}
    for name in DAY_CHANGE:
        assert "public.college_schedule_assert_admin(p_actor, p_tenant)" in first[name], name
    for name in CHANGE:
        assert "public.class_timetable_begin(p_actor, p_tenant, p_section, p_version)" in first[name], name
    for name in ("read_college_schedule", "read_class_timetables", "college_schedule_assert_admin"):
        assert "public.class_timetable_maker(p_actor, p_tenant)" in first[name], name
    for name in ("read_class_timetable", "class_timetable_begin"):
        assert "public.class_timetable_access(p_actor, p_tenant, p_section)" in first[name], name
    assert "public.my_class_actor(p_actor, p_tenant)" in first["read_my_teaching_timetable"]
    asked = "v_student uuid := public.assert_semester_registration_student(p_actor, p_tenant, 'read')"
    assert asked in functions(WEEKS)["read_my_timetable"]


def test_changes_wait_for_each_other():
    for name in ("college_schedule_assert_admin", "class_timetable_begin"):
        assert "PERFORM public.class_timetable_lock(p_tenant)" in functions(EVERYTHING)[name], name


def test_weeks_are_read_only_from_published_timetables():
    week = functions(WEEKS)["class_timetable_week"]
    assert "WHERE NOT s.is_draft" in week
    assert "public.class_timetables " not in week
    assert "clash" not in WEEKS


def test_attendance_and_marks_know_nothing_of_timetables():
    others = [path for path in MIGRATIONS.glob("*.sql") if path.name.startswith(("202612120", "202612300"))]
    assert len(others) == 9
    assert not any("timetable" in path.read_text(encoding="utf-8") for path in others)
