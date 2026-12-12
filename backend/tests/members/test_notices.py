"""Faculty read the notices students read; only who is asking differs."""

from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from app.core.errors import AppError
from app.services.students import student_notices as service
from ..auth_fixtures.institution_client import TENANT

ROW = {
    "notice_id": str(uuid4()), "title": " Exam dates ", "content": "Starts Monday.", "category": "exam",
    "priority": "high", "is_pinned": True, "published_at": "2026-12-10T09:00:00+00:00", "expires_at": None,
}


def test_notices_come_from_the_institution_the_guard_pinned():
    client = MagicMock()
    with patch.object(service.dashboard_repo, "list_published_notices", return_value=[ROW]) as read:
        result = service.get_member_notices({"user_id": str(uuid4()), "institution_id": TENANT}, limit=20, client=client)
    read.assert_called_once_with(client, TENANT, limit=20)
    assert (result.total, result.items[0].title, result.items[0].is_pinned) == (1, "Exam dates", True)


@pytest.mark.parametrize(("member", "limit", "code"), [
    ({"institution_id": TENANT}, 0, "INVALID_FILTER"), ({"institution_id": TENANT}, 21, "INVALID_FILTER"),
    ({"institution_id": None}, 5, "TENANT_MISMATCH"), ({}, 5, "TENANT_MISMATCH"),
])
def test_a_bad_limit_or_missing_institution_never_reaches_the_database(member, limit, code):
    with patch.object(service.dashboard_repo, "list_published_notices") as read:
        with pytest.raises(AppError) as error:
            service.get_member_notices(member, limit=limit, client=MagicMock())
    assert error.value.code == code
    read.assert_not_called()
