from datetime import date
from unittest.mock import MagicMock, patch
from uuid import UUID, uuid4

import pytest

from app.core.errors import AppError
from app.schemas.academics.class_timetables import CollegeHoliday, CollegeSchedule, TimetableDraft
from app.services.academics import class_timetables as service
from app.services.academics.database_errors import translate_deletion_error
from app.services.students import student_context
from ..support import TENANT, principal


SECTION, TIMETABLE, HOLIDAY = (str(uuid4()) for _ in range(3))
PERIOD, OFFERING = UUID("ABCDEF00-0000-4000-8000-00000000ABCD"), uuid4()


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


def test_calls_pass_only_the_signed_in_member_and_the_request():
    user, client = member(), MagicMock()
    client.rpc.return_value.execute.return_value.data = {"institution_id": TENANT}
    schedule = CollegeSchedule(version=3, time_zone=" Asia/Kolkata ", working_days=[1, 2], periods=[
        {"period_id": PERIOD, "name": " Period 1 ", "starts_at": "09:00", "ends_at": "10:00"},
        {"name": "Break", "starts_at": "10:00", "ends_at": "10:15", "is_break": True}])
    draft = TimetableDraft(version=4, starts_on=date(2027, 1, 4), entries=[
        {"weekday": 1, "period_id": PERIOD, "academic_offering_id": OFFERING, "room": " Lab 1 ", "for_group": True},
        {"weekday": 2, "period_id": PERIOD, "academic_offering_id": OFFERING}])
    with patch.object(service, "get_admin_client", return_value=client):
        assert service.schedule(user) == {"institution_id": TENANT}
        service.save_schedule(user, schedule)
        service.add_holiday(user, CollegeHoliday(name=" Break ", starts_on=date(2027, 1, 1), ends_on=date(2027, 1, 3)))
        service.remove_holiday(user, HOLIDAY)
        service.listed(user)
        service.one(user, SECTION)
        service.save(user, SECTION, draft)
        service.publish(user, SECTION, 5)
        service.remove(user, SECTION, TIMETABLE, 6)
        service.teaching_week(user, date(2027, 1, 6))
        service.teaching_week(user, None)
    own = {"p_actor": user["user_id"], "p_tenant": TENANT}
    section = {**own, "p_section": SECTION}
    entry = {"period_id": str(PERIOD), "academic_offering_id": str(OFFERING)}
    assert [call.args for call in client.rpc.call_args_list] == [
        ("read_college_schedule", own),
        ("save_college_schedule", {**own, "p_version": 3, "p_time_zone": "Asia/Kolkata", "p_working_days": [1, 2], "p_periods": [
            {"period_id": str(PERIOD), "name": "Period 1", "starts_at": "09:00", "ends_at": "10:00", "is_break": False},
            {"period_id": None, "name": "Break", "starts_at": "10:00", "ends_at": "10:15", "is_break": True}]}),
        ("add_college_holiday", {**own, "p_name": "Break", "p_starts_on": "2027-01-01", "p_ends_on": "2027-01-03"}),
        ("remove_college_holiday", {**own, "p_holiday": HOLIDAY}),
        ("read_class_timetables", own),
        ("read_class_timetable", section),
        ("save_class_timetable", {**section, "p_version": 4, "p_starts_on": "2027-01-04", "p_entries": [
            {**entry, "weekday": 1, "room": "Lab 1", "for_group": True}, {**entry, "weekday": 2, "room": None, "for_group": False}]}),
        ("publish_class_timetable", {**section, "p_version": 5}),
        ("remove_class_timetable", {**section, "p_version": 6, "p_timetable": TIMETABLE}),
        ("read_my_teaching_timetable", {**own, "p_day": "2027-01-06"}),
        ("read_my_teaching_timetable", {**own, "p_day": None}),
    ]


@pytest.mark.parametrize("user", [{"user_id": str(uuid4())}, {"institution_id": TENANT}])
def test_a_call_without_actor_or_tenant_is_refused_before_the_database(user):
    with patch.object(service, "get_admin_client") as client, pytest.raises(AppError) as error:
        service.listed(user)
    assert error.value.status_code == 403
    client.assert_not_called()


def test_a_student_reads_as_themselves_in_their_own_institution():
    user, client = student("registration.own.read"), MagicMock()
    context, guard = as_student()
    with context, guard as checked, patch.object(service, "get_admin_client", return_value=client):
        service.student_week(user, date(2027, 1, 6))
    client.rpc.assert_called_once_with(
        "read_my_timetable", {"p_actor": user["user_id"], "p_tenant": TENANT, "p_day": "2027-01-06"})
    checked.assert_called_once()


@pytest.mark.parametrize(("user", "institution"), [
    (student(), TENANT), (student("students.read"), TENANT), (student("registration.own.manage"), TENANT),
    (student("registration.own.read", role="admin"), TENANT), (student("registration.own.read", role="faculty"), TENANT),
    (student("registration.own.read"), str(uuid4())),
])
def test_anyone_without_their_own_student_grant_is_refused_before_the_database(user, institution):
    context, guard = as_student(institution)
    with context, guard, patch.object(service, "get_admin_client") as client, pytest.raises(AppError) as error:
        service.student_week(user, None)
    assert error.value.status_code == 403
    client.assert_not_called()


@pytest.mark.parametrize(("code", "status", "public_code"), [
    ("P0002", 404, "TIMETABLE_NOT_FOUND"),
    ("42501", 403, "FORBIDDEN"),
    ("P1801", 403, "TIMETABLE_READ_ONLY"),
    ("P1802", 422, "SCHEDULE_INVALID"),
    ("P1803", 409, "SCHEDULE_IN_USE"),
    ("P1804", 409, "TIMETABLE_CHOICES_CHANGED"),
    ("P1805", 409, "TIMETABLE_CHANGED"),
    ("P1806", 409, "TIMETABLE_CLASHES"),
    ("P1807", 422, "TIMETABLE_START_INVALID"),
    ("P1808", 409, "TIMETABLE_EMPTY"),
    ("P1809", 409, "TIMETABLE_IN_USE"),
    ("23505", 409, "SCHEDULE_HOLIDAY_EXISTS"),
    ("23514", 422, "TIMETABLE_DETAILS_INVALID"),
    ("42883", 503, "TIMETABLE_NOT_INSTALLED"),
    ("PGRST202", 503, "TIMETABLE_NOT_INSTALLED"),
    ("XX000", 500, "ACADEMIC_OPERATION_FAILED"),
])
def test_database_failures_become_clear_errors(code, status, public_code):
    failure = Exception("raw database text")
    failure.code = code
    client = MagicMock()
    client.rpc.return_value.execute.side_effect = failure
    with patch.object(service, "get_admin_client", return_value=client), pytest.raises(AppError) as error:
        service.publish(member(), SECTION, 1)
    assert (error.value.status_code, error.value.code) == (status, public_code)
    assert "raw database text" not in error.value.message


def test_a_section_with_a_timetable_says_why_it_cannot_be_deleted():
    failure = Exception("linked")
    failure.code, failure.details = "P2003", "class_timetables"
    assert "linked class timetables" in translate_deletion_error(failure, "class section").message
