"""My Classes routes, through the real institution role and permission guard."""

from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
import pytest

from app.api.academics.my_classes import router
from app.core.application_routes import register_feature_routes
from app.services.academics import my_classes as service
from ...auth_fixtures.institution_client import TENANT, institution_clients, member as institution_member


def member(role="faculty", permissions=("students.read",)):
    return institution_member(role, permissions)


@pytest.fixture
def client_for():
    with institution_clients(router) as sign_in:
        yield sign_in


def test_routes_are_mounted_for_the_application():
    app = FastAPI()
    register_feature_routes(app)
    paths = app.openapi()["paths"]
    mine = {path: set(methods) for path, methods in paths.items()
            if path.startswith("/api/v1/my-classes") and "/attendance" not in path and "/assessments" not in path}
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
