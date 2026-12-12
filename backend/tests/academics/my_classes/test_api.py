"""My Classes routes, through the real institution role and permission guard."""

from unittest.mock import MagicMock, patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from app.api.academics.my_classes import router
from app.core.application_routes import register_feature_routes
from app.core.errors import AppError, app_error_handler
from app.core.security import get_current_user
from app.services.academics import my_classes as service
from app.services.auth import authorization
from ..support import ORGANIZATION, TENANT


def member(role="faculty", permissions=("students.read",)):
    return {
        "user_id": str(uuid4()), "status": "active", "roles": [role],
        "permissions_resolved": True, "scoped_permissions_resolved": True,
        "effective_permissions": list(permissions),
        "role_assignments": [{
            "role": role, "scope_type": "institution", "scope_id": TENANT,
            "scope_organization_id": ORGANIZATION, "is_active": True, "permissions": list(permissions),
        }],
    }


@pytest.fixture
def client_for():
    """Sign in as a given member of one active institution."""
    institution = {"institution_id": TENANT, "status": "active", "is_active": True}
    with (
        patch.object(authorization, "get_admin_client", return_value=MagicMock()),
        patch.object(authorization.tenancy_repo, "get_institution_by_id", return_value=institution),
    ):
        def sign_in(user):
            app = FastAPI()
            app.add_exception_handler(AppError, app_error_handler)
            app.include_router(router, prefix="/api/v1")
            app.dependency_overrides[get_current_user] = lambda: user
            return TestClient(app)
        yield sign_in


def test_routes_are_mounted_for_the_application():
    app = FastAPI()
    register_feature_routes(app)
    paths = app.openapi()["paths"]
    mine = {path: set(methods) for path, methods in paths.items() if path.startswith("/api/v1/my-classes")}
    assert mine == {
        "/api/v1/my-classes": {"get"},
        "/api/v1/my-classes/{offering_id}": {"get"},
        "/api/v1/my-classes/sections/{section_id}": {"get"},
    }


def test_a_faculty_member_reads_within_their_own_institution(client_for):
    user, offering, section = member(), str(uuid4()), str(uuid4())
    client = client_for(user)
    with (
        patch.object(service, "overview", return_value={"teaching": []}) as overview,
        patch.object(service, "subject_class", return_value={"students": []}) as subject_class,
        patch.object(service, "section", return_value={"classes": []}) as whole_section,
    ):
        assert client.get("/api/v1/my-classes").json() == {"teaching": []}
        assert client.get(f"/api/v1/my-classes/{offering}").json() == {"students": []}
        assert client.get(f"/api/v1/my-classes/sections/{section}").json() == {"classes": []}
    for reader in (overview, subject_class, whole_section):
        signed_in = reader.call_args.args[0]
        assert (signed_in["user_id"], signed_in["institution_id"]) == (user["user_id"], TENANT)
    assert subject_class.call_args.args[1:] == (offering,)
    assert whole_section.call_args.args[1:] == (section,)


@pytest.mark.parametrize("user", [
    member("admin"), member("staff"), member("student"), member(permissions=()),
    member(permissions=("profile.own.read",)), {**member(), "status": "suspended"},
])
def test_everyone_else_is_refused_before_the_service(client_for, user):
    client = client_for(user)
    with patch.object(service, "_read") as reader:
        for path in ("", f"/{uuid4()}", f"/sections/{uuid4()}"):
            assert client.get(f"/api/v1/my-classes{path}").status_code == 403
    reader.assert_not_called()


def test_record_ids_must_be_uuids(client_for):
    client = client_for(member())
    with patch.object(service, "_read") as reader:
        assert client.get("/api/v1/my-classes/not-a-uuid").status_code == 422
        assert client.get("/api/v1/my-classes/sections/not-a-uuid").status_code == 422
    reader.assert_not_called()
