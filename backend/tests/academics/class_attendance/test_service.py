from datetime import date
from unittest.mock import MagicMock, patch
from uuid import UUID, uuid4

import pytest

from app.core.errors import AppError
from app.schemas.academics.class_attendance import ClassMarkCorrections, ClassMarks
from app.services.academics import class_attendance as service
from app.services.students import student_context
from ..support import TENANT, principal


OFFERING, SESSION = str(uuid4()), str(uuid4())
STUDENT = UUID("ABCDEF00-0000-4000-8000-00000000ABCD")


def member():
    return {"user_id": str(uuid4()), "institution_id": TENANT}


def student(*permissions, role="student"):
    user = principal(list(permissions))
    user["roles"] = [role]
    user["role_assignments"][0]["role"] = role
    return user


def as_student(institution=TENANT):
    return (
        patch.object(student_context, "get_student_context", return_value={"institution_id": institution}),
        patch.object(student_context, "assert_student_context_tenant"),
    )


def failing(code):
    failure = Exception("raw database text")
    failure.code = code
    client = MagicMock()
    client.rpc.return_value.execute.side_effect = failure
    return client


def test_class_calls_pass_only_the_signed_in_member_and_the_request():
    user, client = member(), MagicMock()
    client.rpc.return_value.execute.return_value.data = {"institution_id": TENANT}
    marks = ClassMarks(held_on=date(2026, 12, 12), class_number=2, marks={STUDENT: "on_duty"})
    with patch.object(service, "get_admin_client", return_value=client):
        assert service.register(user, OFFERING) == {"institution_id": TENANT}
        service.held(user, OFFERING, SESSION)
        service.mark(user, OFFERING, marks)
        service.correct(user, OFFERING, SESSION, ClassMarkCorrections(version=3, marks={STUDENT: None}))
        service.remove(user, OFFERING, SESSION, 4)
    of_class = {"p_actor": user["user_id"], "p_tenant": TENANT, "p_offering": OFFERING}
    assert [call.args for call in client.rpc.call_args_list] == [
        ("read_class_attendance", of_class),
        ("read_class_attendance_session", {**of_class, "p_session": SESSION}),
        ("mark_class_attendance", {
            **of_class, "p_held_on": "2026-12-12", "p_class_number": 2, "p_marks": {str(STUDENT): "on_duty"}}),
        ("correct_class_attendance", {
            **of_class, "p_session": SESSION, "p_version": 3, "p_marks": {str(STUDENT): None}}),
        ("remove_class_attendance", {**of_class, "p_session": SESSION, "p_version": 4}),
    ]


@pytest.mark.parametrize("user", [{"user_id": str(uuid4())}, {"institution_id": TENANT}])
def test_a_class_call_without_actor_or_tenant_is_refused_before_the_database(user):
    with patch.object(service, "get_admin_client") as client:
        with pytest.raises(AppError) as error:
            service.register(user, OFFERING)
    assert error.value.status_code == 403
    client.assert_not_called()


def test_a_student_reads_as_themselves_in_their_own_institution():
    user, client = student("registration.own.read"), MagicMock()
    context, guard = as_student()
    with context, guard as checked, patch.object(service, "get_admin_client", return_value=client):
        service.own(user)
        service.own_subject(user, OFFERING)
    actor = {"p_actor": user["user_id"], "p_tenant": TENANT}
    assert [call.args for call in client.rpc.call_args_list] == [
        ("read_my_attendance", actor), ("read_my_subject_attendance", {**actor, "p_offering": OFFERING}),
    ]
    assert checked.call_count == 2


@pytest.mark.parametrize(("user", "institution"), [
    (student(), TENANT), (student("students.read"), TENANT), (student("registration.own.manage"), TENANT),
    (student("registration.own.read", role="admin"), TENANT), (student("registration.own.read", role="faculty"), TENANT),
    (student("registration.own.read"), str(uuid4())),
])
def test_anyone_without_their_own_student_grant_is_refused_before_the_database(user, institution):
    context, guard = as_student(institution)
    with context, guard, patch.object(service, "get_admin_client") as client:
        for read in (lambda: service.own(user), lambda: service.own_subject(user, OFFERING)):
            with pytest.raises(AppError) as error:
                read()
            assert error.value.status_code == 403
    client.assert_not_called()


def test_a_student_awaiting_approval_is_refused():
    waiting = AppError("Student account is not approved", 403, "STUDENT_NOT_APPROVED")
    with (
        patch.object(student_context, "get_student_context", side_effect=waiting),
        patch.object(service, "get_admin_client") as client,
        pytest.raises(AppError) as error,
    ):
        service.own(student("registration.own.read"))
    assert error.value.code == "STUDENT_NOT_APPROVED"
    client.assert_not_called()


@pytest.mark.parametrize(("code", "status", "public_code"), [
    ("P0002", 404, "ATTENDANCE_NOT_FOUND"),
    ("42501", 403, "FORBIDDEN"),
    ("P1601", 403, "ATTENDANCE_READ_ONLY"),
    ("P1602", 422, "ATTENDANCE_DAY_INVALID"),
    ("P1603", 403, "ATTENDANCE_LOCKED"),
    ("P1604", 409, "ATTENDANCE_DAY_CHANGED"),
    ("23505", 409, "ATTENDANCE_DAY_CHANGED"),
    ("P1605", 409, "ATTENDANCE_STUDENTS_CHANGED"),
    ("P1606", 409, "ATTENDANCE_CHANGED"),
    ("23514", 422, "ATTENDANCE_MARKS_INVALID"),
    ("42883", 503, "ATTENDANCE_NOT_INSTALLED"),
    ("PGRST202", 503, "ATTENDANCE_NOT_INSTALLED"),
    ("XX000", 500, "ACADEMIC_OPERATION_FAILED"),
])
def test_database_failures_become_clear_errors(code, status, public_code):
    with patch.object(service, "get_admin_client", return_value=failing(code)):
        with pytest.raises(AppError) as error:
            service.remove(member(), OFFERING, SESSION, 1)
    assert (error.value.status_code, error.value.code) == (status, public_code)
    assert "raw database text" not in error.value.message
