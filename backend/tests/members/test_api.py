"""A member's own routes, through the real institution role and permission guard."""

from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
import pytest

from app.api.members.members import router
from app.core.application_routes import register_feature_routes
from app.schemas.members.own_profile import OwnMemberProfile
from app.schemas.students.student_notices import StudentNoticeList
from app.services.members import own_profile
from app.services.students import student_notices
from ..auth_fixtures.institution_client import TENANT, institution_clients, member

PROFILE, NOTICES = "/api/v1/members/me/profile", "/api/v1/members/me/notices"
GRANTS = ("profile.own.read", "notices.read")


@pytest.fixture
def client_for():
    with institution_clients(router) as sign_in:
        yield sign_in


def test_routes_are_mounted_read_only_for_the_application():
    app = FastAPI()
    register_feature_routes(app)
    paths = app.openapi()["paths"]
    assert {path: set(methods) for path, methods in paths.items() if path.startswith("/api/v1/members")} == {
        PROFILE: {"get"}, NOTICES: {"get"},
    }


def test_a_faculty_member_reads_only_their_own_profile_and_institution(client_for):
    user = member(permissions=GRANTS)
    client = client_for(user)
    saved = OwnMemberProfile(
        user_id=user["user_id"], role="faculty", employment_status="not_set", institution_id=TENANT, name="Asha Rao")
    with (
        patch.object(own_profile, "get_own_profile", return_value=saved) as profile,
        patch.object(student_notices, "get_member_notices", return_value=StudentNoticeList()) as notices,
    ):
        # Identities in the address are ignored: the guard has already chosen both.
        other = f"user_id={uuid4()}&institution_id={uuid4()}"
        assert client.get(f"{PROFILE}?{other}").json()["name"] == "Asha Rao"
        assert client.get(f"{NOTICES}?limit=20&{other}").json() == {"items": [], "total": 0}
    for reader in (profile, notices):
        signed_in = reader.call_args.args[0]
        assert (signed_in["user_id"], signed_in["institution_id"]) == (user["user_id"], TENANT)
    assert notices.call_args.kwargs == {"limit": 20}


@pytest.mark.parametrize("user", [
    member("admin", GRANTS), member("staff", GRANTS), member("student", GRANTS), member(),
    {**member(permissions=GRANTS), "status": "suspended"},
])
def test_everyone_else_is_refused_before_any_read(client_for, user):
    client = client_for(user)
    with (
        patch.object(own_profile, "get_own_profile") as profile,
        patch.object(student_notices, "get_member_notices") as notices,
    ):
        assert (client.get(PROFILE).status_code, client.get(NOTICES).status_code) == (403, 403)
    profile.assert_not_called()
    notices.assert_not_called()


def test_each_route_needs_its_own_grant(client_for):
    with (
        patch.object(own_profile, "get_own_profile") as profile,
        patch.object(student_notices, "get_member_notices", return_value=StudentNoticeList()),
    ):
        client = client_for(member(permissions=("notices.read",)))
        assert (client.get(PROFILE).status_code, client.get(NOTICES).status_code) == (403, 200)
    profile.assert_not_called()


@pytest.mark.parametrize("limit", ["0", "21", "many"])
def test_the_notice_limit_is_bounded(client_for, limit):
    with patch.object(student_notices, "get_member_notices") as notices:
        client = client_for(member(permissions=GRANTS))
        assert client.get(f"{NOTICES}?limit={limit}").status_code == 422
    notices.assert_not_called()
