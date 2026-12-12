"""Static checks on the My Classes migrations; who may open which class is covered
by supabase/tests/database/my_classes.test.sql against a local database."""

import re
from pathlib import Path


MIGRATIONS = Path(__file__).resolve().parents[4] / "supabase/migrations"
ACCESS = (MIGRATIONS / "20261212000000_my_class_access.sql").read_text(encoding="utf-8")
READS = (MIGRATIONS / "20261212010000_my_class_reads.sql").read_text(encoding="utf-8")


def functions(sql):
    """Each function's name with its whole definition."""
    return dict(re.findall(r"CREATE FUNCTION public\.(\w+)(\(.*?\$\$;)", sql, re.S))


def test_functions_reading_tables_are_definer_with_an_empty_search_path():
    for name, definition in {**functions(ACCESS), **functions(READS)}.items():
        assert "SET search_path = ''" in definition, name
        if name not in {"teaching_in_effect", "my_class_sort"}:
            assert "SECURITY DEFINER SET search_path = ''" in definition, name


def test_the_migrations_only_read():
    for definition in {**functions(ACCESS), **functions(READS)}.values():
        assert not re.search(r"\b(INSERT INTO|UPDATE|DELETE FROM|TRUNCATE)\b", definition)
        assert " STABLE " in definition or " IMMUTABLE " in definition
    assert not re.search(r"\b(CREATE|ALTER|DROP) TABLE\b", ACCESS + READS)


def test_only_the_three_reads_are_granted_and_every_function_is_revoked_first():
    reads = {"read_my_classes", "read_my_class", "read_my_class_section"}
    assert "GRANT" not in ACCESS
    granted = re.search(r"GRANT EXECUTE ON FUNCTION (.*?)\s+TO service_role;", READS, re.S)
    assert set(re.findall(r"public\.(\w+)\(", granted.group(1))) == reads
    for sql in (ACCESS, READS):
        revoked = re.search(
            r"REVOKE ALL ON FUNCTION (.*?)\s+FROM PUBLIC, anon, authenticated, service_role;", sql, re.S)
        assert set(re.findall(r"public\.(\w+)\(", revoked.group(1))) == set(functions(sql))


def test_every_read_rederives_the_actor_first():
    for name in ("read_my_classes", "read_my_class", "read_my_class_section"):
        body = functions(READS)[name].split("BEGIN", 1)[1].lstrip()
        assert body.startswith("PERFORM public.my_class_actor(p_actor, p_tenant);"), name
