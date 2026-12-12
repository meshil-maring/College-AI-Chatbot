from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from app.core.errors import AppError
from app.services.academics import my_classes as service
from ..support import TENANT


def member():
    return {"user_id": str(uuid4()), "institution_id": TENANT}


def failing(code):
    failure = Exception("raw database text")
    failure.code = code
    client = MagicMock()
    client.rpc.return_value.execute.side_effect = failure
    return client


def test_each_read_passes_only_the_signed_in_member_and_the_requested_id():
    user, record, client = member(), str(uuid4()), MagicMock()
    client.rpc.return_value.execute.return_value.data = {"institution_id": TENANT}
    with patch.object(service, "get_admin_client", return_value=client):
        assert service.overview(user) == {"institution_id": TENANT}
        service.subject_class(user, record)
        service.section(user, record)
    actor = {"p_actor": user["user_id"], "p_tenant": TENANT}
    assert [call.args for call in client.rpc.call_args_list] == [
        ("read_my_classes", actor),
        ("read_my_class", {**actor, "p_offering": record}),
        ("read_my_class_section", {**actor, "p_section": record}),
    ]


@pytest.mark.parametrize("user", [{"user_id": str(uuid4())}, {"institution_id": TENANT}])
def test_a_read_without_actor_or_tenant_is_refused_before_the_database(user):
    with patch.object(service, "get_admin_client") as client:
        with pytest.raises(AppError) as error:
            service.overview(user)
    assert error.value.status_code == 403
    client.assert_not_called()


@pytest.mark.parametrize(("code", "status", "public_code"), [
    ("P0002", 404, "CLASS_NOT_FOUND"),
    ("42501", 403, "FORBIDDEN"),
    ("42883", 503, "MY_CLASSES_NOT_INSTALLED"),
    ("PGRST202", 503, "MY_CLASSES_NOT_INSTALLED"),
    ("XX000", 500, "ACADEMIC_OPERATION_FAILED"),
])
def test_database_failures_become_clear_errors(code, status, public_code):
    with patch.object(service, "get_admin_client", return_value=failing(code)):
        with pytest.raises(AppError) as error:
            service.subject_class(member(), str(uuid4()))
    assert (error.value.status_code, error.value.code) == (status, public_code)
    assert "raw database text" not in error.value.message
