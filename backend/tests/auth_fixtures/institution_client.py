"""Call a router as a member of one active institution, through the real guards."""

from contextlib import contextmanager
from unittest.mock import MagicMock, patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.errors import AppError, app_error_handler
from app.core.security import get_current_user
from app.services.auth import authorization


TENANT = "10000000-0000-0000-0000-000000000001"
ORGANIZATION = "50000000-0000-0000-0000-000000000001"


def member(role="faculty", permissions=()):
    """A signed-in user whose only grant is this role in TENANT."""
    return {
        "user_id": str(uuid4()), "status": "active", "roles": [role],
        "permissions_resolved": True, "scoped_permissions_resolved": True,
        "effective_permissions": list(permissions),
        "role_assignments": [{
            "role": role, "scope_type": "institution", "scope_id": TENANT,
            "scope_organization_id": ORGANIZATION, "is_active": True, "permissions": list(permissions),
        }],
    }


@contextmanager
def institution_clients(router):
    """Yield ``sign_in(user)``, which returns a client for the router mounted at /api/v1."""
    institution = {"institution_id": TENANT, "status": "active", "is_active": True}

    def sign_in(user):
        app = FastAPI()
        app.add_exception_handler(AppError, app_error_handler)
        app.include_router(router, prefix="/api/v1")
        app.dependency_overrides[get_current_user] = lambda: user
        return TestClient(app)

    with (
        patch.object(authorization, "get_admin_client", return_value=MagicMock()),
        patch.object(authorization.tenancy_repo, "get_institution_by_id", return_value=institution),
    ):
        yield sign_in
