from unittest.mock import MagicMock, patch
from uuid import UUID, uuid4

import pytest

from app.core.errors import AppError
from app.schemas.admin.member_profiles import MemberProfileView
from app.services.members import own_profile as service
from ..auth_fixtures.institution_client import TENANT

USER = str(uuid4())
MEMBER = {"user_id": USER, "institution_id": TENANT}
ACCOUNT = {"id": USER, "first_name": "Asha", "last_name": "Rao", "email": "asha@example.com", "status": "active"}
VIEW = MemberProfileView(
    user_id=USER, role="faculty", employment_status="active",
    common={"employee_id": "EMP-1", "designation": "Assistant Professor", "joining_date": "2024-07-01"},
    faculty={"employment_type": "permanent", "employment_start_date": "2024-07-01", "qualification": "M.Tech"},
    primary_department={"department_id": str(uuid4()), "code": "CSE", "name": "Computer Science"},
)
IN_CHARGE = {
    "responsibility": "class_in_charge", "target_code": "A", "target_name": "Section A",
    "section": {"batch_name": "CSE 2026", "period": "current"}, "starts_on": "2026-07-01", "planned_end_on": None,
}


@pytest.fixture
def database():
    client = MagicMock()
    client.rpc.return_value.execute.return_value.data = [IN_CHARGE]
    with (
        patch.object(service, "get_admin_client", return_value=client),
        patch.object(service.member_profiles, "get_profile", return_value=VIEW) as profile,
        patch.object(service.membership_repo, "get_user", return_value=ACCOUNT) as account,
    ):
        client.profile, client.account = profile, account
        yield client


def failing(code):
    failure = Exception("raw database text")
    failure.code = code
    return failure


def test_the_profile_joins_employee_details_account_and_responsibilities(database):
    result = service.get_own_profile(MEMBER)
    assert (result.name, result.email, str(result.institution_id)) == ("Asha Rao", "asha@example.com", TENANT)
    assert (result.common.employee_id, result.faculty.qualification) == ("EMP-1", "M.Tech")
    assert result.primary_department.code == "CSE"
    (duty,) = result.responsibilities
    assert (duty.target_name, duty.section["batch_name"]) == ("Section A", "CSE 2026")


def test_every_read_is_for_the_signed_in_member_only(database):
    service.get_own_profile({**MEMBER, "email": "someone@else.example"})
    assert database.profile.call_args.args == (UUID(TENANT), UUID(USER))
    assert database.account.call_args.args == (database, UUID(USER))
    database.rpc.assert_called_once_with("read_my_responsibilities", {"p_actor": USER, "p_tenant": TENANT})


@pytest.mark.parametrize("code", ["PGRST202", "42883"])
def test_the_profile_still_opens_before_the_database_update(database, code):
    database.rpc.return_value.execute.side_effect = failing(code)
    result = service.get_own_profile(MEMBER)
    assert result.responsibilities is None
    assert result.common.employee_id == "EMP-1"


def test_other_database_failures_are_reported_without_their_text(database):
    database.rpc.return_value.execute.side_effect = failing("XX000")
    with pytest.raises(AppError) as error:
        service.get_own_profile(MEMBER)
    assert (error.value.status_code, error.value.code) == (502, "OWN_PROFILE_UNAVAILABLE")
    assert "raw database text" not in error.value.message


def test_an_account_without_employee_details_or_a_name_still_has_a_profile(database):
    database.profile.return_value = MemberProfileView(user_id=USER, role="faculty", employment_status="not_set")
    database.account.return_value = {**ACCOUNT, "first_name": None, "last_name": None}
    database.rpc.return_value.execute.return_value.data = []
    result = service.get_own_profile(MEMBER)
    assert (result.name, result.common, result.faculty, result.responsibilities) == ("", None, None, [])
