"""Unsafe or incomplete deployment settings stop startup; local ones only warn."""

from __future__ import annotations

import logging

import pytest
from pydantic import ValidationError

from app.config import DEV_TEST_ENVIRONMENTS, Settings
from app.core.configuration.environment_files import backend_env_files
from app.core.startup_validation import (
    collect_configuration_checks,
    run_startup_configuration_validation,
)

from .support import FAKE_ANON_KEY, FAKE_SERVICE_KEY, production_settings

PRODUCTION_ENVIRONMENTS = ["production", "prod", "staging", ""]


def test_dev_test_mode_defaults_to_false():
    config = Settings(_env_file=None)
    assert config.dev_test_mode is False


def test_environment_defaults_to_local_development():
    config = Settings(_env_file=None)
    assert (config.environment or "").strip().lower() in DEV_TEST_ENVIRONMENTS


def test_fully_configured_production_settings_pass_validation():
    config = production_settings()
    checks = run_startup_configuration_validation(config)  # must not raise
    assert all(check.ok for check in checks)
    names = {check.name for check in checks}
    assert {
        "SUPABASE_URL",
        "SUPABASE_PUBLISHABLE_KEY",
        "SUPABASE_SECRET_KEY",
        "SUPABASE_JWKS_URL",
        "OPENROUTER_API_KEY",
        "R2_ENDPOINT_URL",
        "R2_ACCESS_KEY_ID",
        "R2_SECRET_ACCESS_KEY",
        "R2_BUCKET",
        "ALLOWED_HOSTS",
        "AI_PROVIDER",
        "DEV_TEST_MODE",
        "APP_DEBUG",
        "MAILGUN_API_KEY",
        "MAILGUN_DOMAIN",
        "MAILGUN_BASE_URL",
        "MAILGUN_WEBHOOK_SIGNING_KEY",
    } <= names


@pytest.mark.parametrize(
    "missing",
    ["supabase_url", "supabase_publishable_key", "supabase_secret_key", "supabase_jwks_url"],
)
def test_missing_required_production_config_stops_startup(missing):
    config = production_settings(**{missing: ""})
    with pytest.raises(RuntimeError) as exc_info:
        run_startup_configuration_validation(config)
    message = str(exc_info.value)
    assert missing.upper() in message  # the VARIABLE NAME is named ...
    assert "refuses to start" in message  # ... clearly, and ...
    # ... the configured values are never echoed back.
    assert FAKE_SERVICE_KEY not in message
    assert FAKE_ANON_KEY not in message
    assert "prod-ref.supabase.co" not in message


def test_debug_true_stops_startup_outside_local_environments():
    config = production_settings(APP_DEBUG=True)
    with pytest.raises(RuntimeError) as exc_info:
        run_startup_configuration_validation(config)
    assert "set APP_DEBUG=false" in str(exc_info.value)


def test_debug_is_switched_off_by_the_variable_the_failed_check_names(monkeypatch):
    """Following the startup message must work; it once named an ignored variable."""
    checks = collect_configuration_checks(production_settings(APP_DEBUG=True))
    [failed] = [check.name for check in checks if not check.ok]
    monkeypatch.setenv(failed, "false")
    assert Settings(_env_file=None).debug is False


def test_invalid_outbox_encryption_key_stops_production_startup():
    config = production_settings(email_outbox_token_encryption_key="not-a-fernet-key")
    with pytest.raises(RuntimeError) as exc_info:
        run_startup_configuration_validation(config)
    assert "EMAIL_OUTBOX_TOKEN_ENCRYPTION_KEY" in str(exc_info.value)


@pytest.mark.parametrize("environment", ["development", "dev", "local", "test", "testing"])
def test_incomplete_local_configuration_only_warns(environment, caplog):
    """Local development stays usable; problems are visible but non-fatal."""
    config = Settings(
        _env_file=None,
        environment=environment,
        dev_test_mode=False,
        supabase_url="",
        supabase_publishable_key="",
        supabase_secret_key="",
        supabase_jwks_url="",
    )
    with caplog.at_level(logging.WARNING):
        checks = run_startup_configuration_validation(config)
    assert any(not check.ok for check in checks)
    assert any("Configuration validation found" in record.message for record in caplog.records)


def test_shipped_settings_pass_their_own_validation(caplog):
    """The developer's actual running configuration satisfies the guard.

    This project's working configuration is a local development one; if the
    configuration ever drifted into an unsafe combination, this test fails.
    Other tests never read ``.env`` (see ``conftest.py``), so it is loaded here.
    """
    config = Settings(_env_file=backend_env_files())
    with caplog.at_level(logging.WARNING):
        run_startup_configuration_validation(config)  # must not raise
    assert "refuses to start" not in caplog.text


@pytest.mark.parametrize("environment", PRODUCTION_ENVIRONMENTS)
def test_dev_test_mode_true_with_production_environment_is_refused(environment):
    """The dev auth routes can never be enabled in a deployment."""
    with pytest.raises(ValidationError):
        Settings(_env_file=None, environment=environment, dev_test_mode=True)
