"""Static checks on the class attendance migrations; who may mark, for which days and how
marks are counted is covered by supabase/tests/database/class_attendance.test.sql."""

import re
from pathlib import Path


MIGRATIONS = Path(__file__).resolve().parents[4] / "supabase/migrations"
RECORDS, READS, COMMANDS = ALL = tuple(
    (MIGRATIONS / name).read_text(encoding="utf-8") for name in (
        "20261212030000_class_attendance.sql", "20261212040000_class_attendance_reads.sql",
        "20261212050000_class_attendance_commands.sql"))
TABLES = {"class_attendance_sessions", "class_attendance_marks", "class_attendance_changes"}
# Only arithmetic on their own arguments.
PURE = {"class_attendance_rules", "class_attendance_attended", "class_attendance_is_low", "class_attendance_acting_as"}
WRITES = r"\b(INSERT INTO|UPDATE public|DELETE FROM|TRUNCATE)\b"


def functions(sql):
    """Each function's name with its whole definition."""
    return dict(re.findall(r"CREATE FUNCTION public\.(\w+)(\(.*?\$\$;)", sql, re.S))


def named(sql, opening, closing):
    return set(re.findall(r"public\.(\w+)", re.search(rf"{opening} (.*?)\s+{closing}", sql, re.S).group(1)))


def test_the_tables_are_closed_to_every_api_role():
    assert set(re.findall(r"CREATE TABLE public\.(\w+)", "".join(ALL))) == TABLES
    assert set(re.findall(r"ALTER TABLE public\.(\w+) ENABLE ROW LEVEL SECURITY;", RECORDS)) == TABLES
    assert named(RECORDS, "REVOKE ALL ON TABLE", "FROM PUBLIC, anon, authenticated, service_role;") == TABLES
    assert not re.search(r"\b(CREATE POLICY|GRANT [^;]* ON TABLE)\b", "".join(ALL))


def test_functions_reading_tables_are_definer_with_an_empty_search_path():
    for name, definition in functions("".join(ALL)).items():
        assert "SET search_path = ''" in definition, name
        assert ("SECURITY DEFINER SET search_path = ''" in definition) == (name not in PURE), name


def test_only_the_reads_and_commands_are_granted_and_every_function_is_revoked_first():
    assert "GRANT" not in RECORDS
    assert named(READS, "GRANT EXECUTE ON FUNCTION", "TO service_role;") == {
        "read_class_attendance", "read_class_attendance_session", "read_my_attendance", "read_my_subject_attendance"}
    assert named(COMMANDS, "GRANT EXECUTE ON FUNCTION", "TO service_role;") == {
        "mark_class_attendance", "correct_class_attendance", "remove_class_attendance"}
    for sql in ALL:
        assert named(sql, "REVOKE ALL ON FUNCTION", "FROM PUBLIC, anon, authenticated, service_role;") == set(functions(sql))


def test_reads_never_write_and_every_command_is_logged():
    for name, definition in {**functions(RECORDS), **functions(READS)}.items():
        assert not re.search(WRITES, definition), name
    for name in ("mark_class_attendance", "correct_class_attendance", "remove_class_attendance"):
        assert "INSERT INTO public.admin_audit_log" in functions(COMMANDS)[name], name


def test_the_caller_is_checked_before_anything_is_read_or_written():
    body = {name: definition.split("\nBEGIN", 1)[-1].lstrip() for name, definition in functions("".join(ALL)).items()}
    assert body["class_attendance_access"].startswith("PERFORM public.my_class_actor(p_actor, p_tenant);")
    for name in ("read_class_attendance", "read_class_attendance_session", "mark_class_attendance", "class_attendance_lock"):
        assert "public.class_attendance_access(p_actor, p_tenant, p_offering)" in body[name].split(";", 1)[0], name
    for name in ("correct_class_attendance", "remove_class_attendance"):
        assert "public.class_attendance_lock(p_actor, p_tenant, p_offering, p_session, p_version)" in body[name].split(";", 1)[0], name
    for name in ("read_my_attendance", "read_my_subject_attendance"):
        assert "v_student uuid := public.assert_semester_registration_student(p_actor, p_tenant, 'read')" in functions(READS)[name]


def test_the_owners_numbers_are_written_once():
    rules = functions(RECORDS)["class_attendance_rules"]
    assert "SELECT 7, 75;" in rules
    code = re.sub(r"--[^\n]*", "", "".join(ALL)).replace(rules, "")
    assert not re.search(r"\b(7|75)\b", code)
