from datetime import date
from unittest.mock import MagicMock, patch
from uuid import UUID, uuid4

import pytest

from app.core.errors import AppError
from app.schemas.academics.class_assessments import AssessmentDetails, AssessmentMarks, AssessmentUpdate
from app.services.academics import class_assessments as service
from app.services.students import student_context
from ..support import TENANT, principal


OFFERING, ASSESSMENT = str(uuid4()), str(uuid4())
STUDENT, OTHER, THIRD = UUID("ABCDEF00-0000-4000-8000-00000000ABCD"), uuid4(), uuid4()
DETAILS = {"name": " Test 1 ", "kind": "test", "held_on": date(2026, 12, 12), "maximum": 20}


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


def test_class_calls_pass_only_the_signed_in_member_and_the_request():
    user, client = member(), MagicMock()
    client.rpc.return_value.execute.return_value.data = {"institution_id": TENANT}
    marks = AssessmentMarks(version=3, marks={STUDENT: 17.35, OTHER: "absent", THIRD: None})
    with patch.object(service, "get_admin_client", return_value=client):
        assert service.listed(user, OFFERING) == {"institution_id": TENANT}
        service.one(user, OFFERING, ASSESSMENT)
        service.create(user, OFFERING, AssessmentDetails(**DETAILS))
        service.update(user, OFFERING, ASSESSMENT, AssessmentUpdate(**DETAILS, pass_mark=7.5, version=2))
        service.save_marks(user, OFFERING, ASSESSMENT, marks)
        service.publish(user, OFFERING, ASSESSMENT, 4)
        service.remove(user, OFFERING, ASSESSMENT, 5)
    of_class = {"p_actor": user["user_id"], "p_tenant": TENANT, "p_offering": OFFERING}
    of_one = {**of_class, "p_assessment": ASSESSMENT}
    details = {"p_name": "Test 1", "p_kind": "test", "p_held_on": "2026-12-12", "p_maximum": 20.0}
    assert [call.args for call in client.rpc.call_args_list] == [
        ("read_class_assessments", of_class),
        ("read_class_assessment", of_one),
        ("create_class_assessment", {**of_class, **details, "p_pass_mark": None}),
        ("update_class_assessment", {**of_one, **details, "p_version": 2, "p_pass_mark": 7.5}),
        ("save_class_assessment_marks", {
            **of_one, "p_version": 3, "p_marks": {str(STUDENT): 17.35, str(OTHER): "absent", str(THIRD): None}}),
        ("publish_class_assessment", {**of_one, "p_version": 4}),
        ("remove_class_assessment", {**of_one, "p_version": 5}),
    ]


@pytest.mark.parametrize("user", [{"user_id": str(uuid4())}, {"institution_id": TENANT}])
def test_a_class_call_without_actor_or_tenant_is_refused_before_the_database(user):
    with patch.object(service, "get_admin_client") as client, pytest.raises(AppError) as error:
        service.listed(user, OFFERING)
    assert error.value.status_code == 403
    client.assert_not_called()


def test_a_student_reads_as_themselves_in_their_own_institution():
    user, client = student("registration.own.read"), MagicMock()
    context, guard = as_student()
    with context, guard as checked, patch.object(service, "get_admin_client", return_value=client):
        service.own(user)
    client.rpc.assert_called_once_with("read_my_marks", {"p_actor": user["user_id"], "p_tenant": TENANT})
    checked.assert_called_once()


@pytest.mark.parametrize(("user", "institution"), [
    (student(), TENANT), (student("students.read"), TENANT), (student("registration.own.manage"), TENANT),
    (student("registration.own.read", role="admin"), TENANT), (student("registration.own.read", role="faculty"), TENANT),
    (student("registration.own.read"), str(uuid4())),
])
def test_anyone_without_their_own_student_grant_is_refused_before_the_database(user, institution):
    context, guard = as_student(institution)
    with context, guard, patch.object(service, "get_admin_client") as client, pytest.raises(AppError) as error:
        service.own(user)
    assert error.value.status_code == 403
    client.assert_not_called()


@pytest.mark.parametrize(("code", "status", "public_code"), [
    ("P0002", 404, "MARKS_NOT_FOUND"),
    ("42501", 403, "FORBIDDEN"),
    ("P1701", 403, "MARKS_READ_ONLY"),
    ("P1702", 422, "MARKS_DAY_INVALID"),
    ("P1703", 403, "MARKS_LOCKED"),
    ("P1704", 409, "MARKS_STUDENTS_CHANGED"),
    ("P1705", 409, "MARKS_CHANGED"),
    ("P1706", 422, "MARKS_ABOVE_MAXIMUM"),
    ("P1707", 409, "MARKS_MISSING"),
    ("P1708", 409, "MARKS_ALREADY_PUBLISHED"),
    ("23505", 409, "MARKS_NAME_TAKEN"),
    ("23514", 422, "MARKS_DETAILS_INVALID"),
    ("42883", 503, "MARKS_NOT_INSTALLED"),
    ("PGRST202", 503, "MARKS_NOT_INSTALLED"),
    ("XX000", 500, "ACADEMIC_OPERATION_FAILED"),
])
def test_database_failures_become_clear_errors(code, status, public_code):
    failure = Exception("raw database text")
    failure.code = code
    client = MagicMock()
    client.rpc.return_value.execute.side_effect = failure
    with patch.object(service, "get_admin_client", return_value=client), pytest.raises(AppError) as error:
        service.publish(member(), OFFERING, ASSESSMENT, 1)
    assert (error.value.status_code, error.value.code) == (status, public_code)
    assert "raw database text" not in error.value.message
