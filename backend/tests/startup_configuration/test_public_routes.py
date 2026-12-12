"""Dev-only routes stay hidden and ``/health`` is public, stable and non-sensitive."""

from __future__ import annotations

from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app

client = TestClient(app, raise_server_exceptions=False)


@pytest.mark.parametrize(
    "route",
    [
        "/api/v1/dev/auth/forgot-password",
        "/api/v1/dev/auth/change-password",
        "/api/v1/dev/auth/admin/reset-student-password",
    ],
)
def test_dev_auth_routes_return_404_with_flag_off(route):
    """DEV_TEST_MODE=false (the shipped default) → every dev route is 404."""
    original = settings.dev_test_mode
    settings.dev_test_mode = False
    try:
        with patch("app.db.supabase.create_client") as never_client:
            response = client.post(route, json={})
        assert response.status_code == 404
        assert response.json() == {
            "error": {"code": "NOT_FOUND", "message": "Not found"}
        }
        never_client.assert_not_called()
    finally:
        settings.dev_test_mode = original


def test_health_endpoint_is_public_and_minimal():
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert set(body) == {"status", "service", "environment"}
    # No secrets, tokens, URLs, keys or connection details are exposed.
    rendered = str(body)
    for forbidden in (
        "key",
        "secret",
        "token",
        "password",
        "supabase.co",
        "service_role",
    ):
        assert forbidden not in rendered.lower()


def test_health_endpoint_requires_no_authorization_header():
    response = client.get("/health", headers={})
    assert response.status_code == 200
