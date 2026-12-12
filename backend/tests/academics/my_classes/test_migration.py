"""Static checks on the migrations behind a Faculty member's own reads; who may open
what is covered by supabase/tests/database/my_classes.test.sql on a local database."""

import re
from pathlib import Path


MIGRATIONS = Path(__file__).resolve().parents[4] / "supabase/migrations"
ACCESS = (MIGRATIONS / "20261212000000_my_class_access.sql").read_text(encoding="utf-8")
READS = (MIGRATIONS / "20261212010000_my_class_reads.sql").read_text(encoding="utf-8")
RESPONSIBILITIES = (MIGRATIONS / "20261212020000_my_responsibilities.sql").read_text(encoding="utf-8")
ALL = (ACCESS, READS, RESPONSIBILITIES)


def functions(sql):
    """Each function's name with its whole definition."""
    return dict(re.findall(r"CREATE FUNCTION public\.(\w+)(\(.*?\$\$;)", sql, re.S))


def test_functions_reading_tables_are_definer_with_an_empty_search_path():
    for name, definition in functions("".join(ALL)).items():
        assert "SET search_path = ''" in definition, name
        if name not in {"teaching_in_effect", "my_class_sort"}:
            assert "SECURITY DEFINER SET search_path = ''" in definition, name


def test_the_migrations_only_read():
    for definition in functions("".join(ALL)).values():
        assert not re.search(r"\b(INSERT INTO|UPDATE|DELETE FROM|TRUNCATE)\b", definition)
        assert " STABLE " in definition or " IMMUTABLE " in definition
    assert not re.search(r"\b(CREATE|ALTER|DROP) TABLE\b", "".join(ALL))


def test_only_the_reads_are_granted_and_every_function_is_revoked_first():
    assert "GRANT" not in ACCESS
    for sql, reads in (
        (READS, {"read_my_classes", "read_my_class", "read_my_class_section"}),
        (RESPONSIBILITIES, {"read_my_responsibilities"}),
    ):
        granted = re.search(r"GRANT EXECUTE ON FUNCTION (.*?)\s+TO service_role;", sql, re.S)
        assert set(re.findall(r"public\.(\w+)\(", granted.group(1))) == reads
    for sql in ALL:
        revoked = re.search(
            r"REVOKE ALL ON FUNCTION (.*?)\s+FROM PUBLIC, anon, authenticated, service_role;", sql, re.S)
        assert set(re.findall(r"public\.(\w+)\(", revoked.group(1))) == set(functions(sql))


def test_every_read_rederives_the_actor_first():
    for name in ("read_my_classes", "read_my_class", "read_my_class_section", "read_my_responsibilities"):
        body = functions("".join(ALL))[name].split("BEGIN", 1)[1].lstrip()
        assert body.startswith("PERFORM public.my_class_actor(p_actor, p_tenant);"), name
