"""Static checks on the class assessment migrations; who may enter and correct marks, and how
they add up, is covered by supabase/tests/database/class_assessments.test.sql."""

import re
from pathlib import Path


MIGRATIONS = Path(__file__).resolve().parents[4] / "supabase/migrations"
RECORDS, READS, COMMANDS = ALL = tuple(
    (MIGRATIONS / name).read_text(encoding="utf-8") for name in (
        "20261230000000_class_assessments.sql", "20261230010000_class_assessment_reads.sql",
        "20261230020000_class_assessment_commands.sql"))
TABLES = {"class_assessments", "class_assessment_marks", "class_assessment_changes"}
# Only arithmetic on their own arguments.
PURE = {
    "class_assessment_rules", "class_assessment_teacher_until", "class_assessment_acting_as",
    "class_assessment_mark", "class_assessment_assert_day",
}
READ = {"read_class_assessments", "read_class_assessment", "read_my_marks"}
CHANGE = {"update_class_assessment", "save_class_assessment_marks", "publish_class_assessment", "remove_class_assessment"}
WRITES = r"\b(INSERT INTO|UPDATE public|DELETE FROM|TRUNCATE)\b"


def functions(sql):
    """Each function's name with its whole definition."""
    return dict(re.findall(r"CREATE FUNCTION public\.(\w+)(\(.*?\$\$;)", sql, re.S))


def named(sql, opening, closing):
    return set(re.findall(r"public\.(\w+)", re.search(rf"{opening}\s(.*?)\s+{closing}", sql, re.S).group(1)))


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
    assert named(READS, "GRANT EXECUTE ON FUNCTION", "TO service_role;") == READ
    assert named(COMMANDS, "GRANT EXECUTE ON FUNCTION", "TO service_role;") == CHANGE | {"create_class_assessment"}
    for sql in ALL:
        assert named(sql, "REVOKE ALL ON FUNCTION", "FROM PUBLIC, anon, authenticated, service_role;") == set(functions(sql))


def test_reads_never_write_and_every_command_is_logged():
    for name, definition in {**functions(RECORDS), **functions(READS)}.items():
        assert not re.search(WRITES, definition), name
    for name in CHANGE | {"create_class_assessment"}:
        assert "PERFORM public.class_assessment_log(" in functions(COMMANDS)[name], name


def test_the_caller_is_checked_before_anything_is_read_or_written():
    body = {name: definition.split("\nBEGIN", 1)[-1].lstrip() for name, definition in functions("".join(ALL)).items()}
    assert "public.class_attendance_access(p_actor, p_tenant, p_offering)" in body["class_assessment_access"].split(";", 1)[0]
    for name in ("read_class_assessments", "read_class_assessment", "create_class_assessment", "class_assessment_lock"):
        assert "public.class_assessment_access(p_actor, p_tenant, p_offering)" in body[name].split(";", 1)[0], name
    for name in CHANGE:
        locked = "public.class_assessment_lock(p_actor, p_tenant, p_offering, p_assessment, p_version)"
        assert locked in body[name].split(";", 1)[0], name
    asked = "v_student uuid := public.assert_semester_registration_student(p_actor, p_tenant, 'read')"
    assert asked in functions(READS)["read_my_marks"]


def test_a_student_reads_only_published_marks_and_nothing_about_the_class():
    own = functions(READS)["read_my_marks"]
    assert "public.class_assessment_published(p_tenant, NULL, v_student)" in own
    assert not re.search(r"public\.class_assessments?_(marks|changes|json)\b|public\.class_assessments\b|avg\(|rank\(", own)
    published = functions(READS)["class_assessment_published"]
    assert "a.published_at IS NOT NULL AND a.removed_at IS NULL" in published


def test_the_owners_number_is_written_once():
    rules = functions(RECORDS)["class_assessment_rules"]
    assert "SELECT 7;" in rules
    assert not re.search(r"\b7\b", re.sub(r"--[^\n]*", "", "".join(ALL)).replace(rules, ""))
