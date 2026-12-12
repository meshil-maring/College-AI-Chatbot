"""Class attendance routes, through the real institution role and permission guard."""

from datetime import date
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
import pytest

from app.api.academics.class_attendance import router
from app.core.application_routes import register_feature_routes
from app.services.academics import class_attendance as service
from ...auth_fixtures.institution_client import TENANT, institution_clients, member as institution_member


OFFERING, SESSION, STUDENT = str(uuid4()), str(uuid4()), str(uuid4())
CLASS = f"/api/v1/my-classes/{OFFERING}/attendance"
MARKS = {"held_on": "2026-12-12", "class_number": 1, "marks": {STUDENT: "present"}}
CORRECTIONS = {"version": 2, "marks": {STUDENT: "late"}}


def member(role="faculty", permissions=("students.read",)):
    return institution_member(role, permissions)


@pytest.fixture
def client_for():
    with institution_clients(router) as sign_in:
        yield sign_in


def requests(client):
    """Every class route, called the way the page calls it."""
    return [
        client.get(CLASS), client.post(CLASS, json=MARKS), client.get(f"{CLASS}/{SESSION}"),
        client.patch(f"{CLASS}/{SESSION}", json=CORRECTIONS), client.delete(f"{CLASS}/{SESSION}?version=2"),
    ]


def test_routes_are_mounted_for_the_application():
    app = FastAPI()
    register_feature_routes(app)
    paths = app.openapi()["paths"]
    mine = {path: set(methods) for path, methods in paths.items() if "attendance" in path}
    assert mine == {
        "/api/v1/my-classes/{offering_id}/attendance": {"get", "post"},
        "/api/v1/my-classes/{offering_id}/attendance/{session_id}": {"get", "patch", "delete"},
        "/api/v1/my-attendance": {"get"},
        "/api/v1/my-attendance/{offering_id}": {"get"},
    }


def test_a_faculty_member_works_within_their_own_institution(client_for):
    user = member()
    client = client_for(user)
    names = ("register", "mark", "held", "correct", "remove")
    patches = {name: patch.object(service, name, return_value={"called": name}) for name in names}
    calls = {name: patcher.start() for name, patcher in patches.items()}
    try:
        responses = requests(client)
    finally:
        patch.stopall()
    assert [response.json()["called"] for response in responses] == list(names)
    assert [response.status_code for response in responses] == [200, 201, 200, 200, 200]
    for call in calls.values():
        signed_in = call.call_args.args[0]
        assert (signed_in["user_id"], signed_in["institution_id"]) == (user["user_id"], TENANT)
        assert call.call_args.args[1] == OFFERING
    marked, corrected = calls["mark"].call_args.args[2], calls["correct"].call_args.args[3]
    assert (marked.held_on, marked.class_number) == (date(2026, 12, 12), 1)
    assert {str(key): mark for key, mark in marked.marks.items()} == {STUDENT: "present"}
    assert corrected.version == 2
    assert calls["held"].call_args.args[2] == calls["correct"].call_args.args[2] == SESSION
    assert calls["remove"].call_args.args[2:] == (SESSION, 2)


@pytest.mark.parametrize("user", [
    member("admin"), member("staff"), member("student"), member(permissions=()),
    member(permissions=("profile.own.read",)), {**member(), "status": "suspended"},
])
def test_everyone_else_is_refused_before_the_service(client_for, user):
    with patch.object(service, "_call") as called:
        assert {response.status_code for response in requests(client_for(user))} == {403}
    called.assert_not_called()


def test_a_student_reads_only_through_their_own_routes(client_for):
    user = member("student", ("registration.own.read",))
    client = client_for(user)
    with (
        patch.object(service, "own", return_value={"subjects": []}) as own,
        patch.object(service, "own_subject", return_value={"classes": []}) as subject,
    ):
        assert client.get("/api/v1/my-attendance").json() == {"subjects": []}
        assert client.get(f"/api/v1/my-attendance/{OFFERING}").json() == {"classes": []}
    own.assert_called_once_with(user)
    subject.assert_called_once_with(user, OFFERING)


@pytest.mark.parametrize("change", [
    {"held_on": "yesterday"}, {"class_number": 0}, {"class_number": 51}, {"marks": {}},
    {"marks": {"not-a-uuid": "present"}}, {"marks": {STUDENT: "sick"}}, {"marks": {STUDENT: None}},
    {"marked_by": STUDENT}, {"marks": {str(uuid4()): "present" for _ in range(1001)}},
])
def test_a_class_is_marked_with_a_day_and_one_of_four_marks_for_each_student(client_for, change):
    with patch.object(service, "_call") as called:
        assert client_for(member()).post(CLASS, json={**MARKS, **change}).status_code == 422
    called.assert_not_called()


def test_a_correction_names_its_version_and_may_take_a_mark_back(client_for):
    client = client_for(member())
    with patch.object(service, "correct", return_value={}) as correct:
        for body in ({"marks": {STUDENT: "late"}}, {**CORRECTIONS, "version": 0}, {**CORRECTIONS, "marks": {}},
                     {**CORRECTIONS, "marks": {STUDENT: "sick"}}, {**CORRECTIONS, "held_on": "2026-12-12"}):
            assert client.patch(f"{CLASS}/{SESSION}", json=body).status_code == 422
        correct.assert_not_called()
        assert client.patch(f"{CLASS}/{SESSION}", json={**CORRECTIONS, "marks": {STUDENT: None}}).status_code == 200
    assert list(correct.call_args.args[3].marks.values()) == [None]


def test_ids_and_the_version_to_remove_are_checked(client_for):
    client = client_for(member())
    with patch.object(service, "_call") as called:
        for url in ("/api/v1/my-classes/nope/attendance", f"{CLASS}/nope", "/api/v1/my-attendance/nope"):
            assert client.get(url).status_code == 422
        for query in ("", "?version=0", "?version=x", "?version=99999999999"):
            assert client.delete(f"{CLASS}/{SESSION}{query}").status_code == 422
    called.assert_not_called()
