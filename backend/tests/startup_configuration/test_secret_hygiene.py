"""Validation details and logs never contain a configured secret value."""

from __future__ import annotations

import logging

import pytest

from app.core.startup_validation import (
    collect_configuration_checks,
    run_startup_configuration_validation,
)

from .support import (
    FAKE_ANON_KEY,
    FAKE_OPENROUTER_KEY,
    FAKE_SERVICE_KEY,
    production_settings,
)


def test_check_details_never_contain_secret_values():
    config = production_settings(
        openrouter_api_key=FAKE_OPENROUTER_KEY,
        r2_secret_access_key="r2-secret-value-abcdef",
    )
    checks = collect_configuration_checks(config)
    rendered = "; ".join(f"{c.name}: {c.detail}" for c in checks)
    for secret in (
        FAKE_SERVICE_KEY,
        FAKE_ANON_KEY,
        FAKE_OPENROUTER_KEY,
        "r2-secret-value-abcdef",
    ):
        assert secret not in rendered


def test_failure_log_lines_never_contain_secret_values(caplog):
    config = production_settings(supabase_secret_key="")
    with caplog.at_level(logging.WARNING):
        with pytest.raises(RuntimeError):
            run_startup_configuration_validation(config)
    assert FAKE_ANON_KEY not in caplog.text
    assert "prod-ref.supabase.co" not in caplog.text
