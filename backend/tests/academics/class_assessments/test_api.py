"""Class assessment routes, through the real institution role and permission guard."""

from decimal import Decimal
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
import pytest

from app.api.academics.class_assessments import router
from app.core.application_routes import register_feature_routes
from app.services.academics import class_assessments as service
from ...auth_fixtures.institution_client import TENANT, institution_clients, member as institution_member


OFFERING, ASSESSMENT, STUDENT = str(uuid4()), str(uuid4()), str(uuid4())
CLASS = f"/api/v1/my-classes/{OFFERING}/assessments"
ONE = f"{CLASS}/{ASSESSMENT}"
DETAILS = {"name": "Test 1", "kind": "test", "held_on": "2026-12-12", "maximum": 20, "pass_mark": 8}
MARKS = {"version": 2, "marks": {STUDENT: 17.5}}


def member(role="faculty", permissions=("students.read",)):
    return institution_member(role, permissions)


@pytest.fixture
def client_for():
    with institution_clients(router) as sign_in:
        yield sign_in


def requests(client):
    """Every class route, called the way the page calls it."""
    return [
        client.get(CLASS), client.post(CLASS, json=DETAILS), client.get(ONE),
        client.patch(ONE, json={**DETAILS, "version": 2}), client.patch(f"{ONE}/marks", json=MARKS),
        client.post(f"{ONE}/publish", json={"version": 2}), client.delete(f"{ONE}?version=2"),
    ]


def test_routes_are_mounted_for_the_application():
    app = FastAPI()
    register_feature_routes(app)
    paths = app.openapi()["paths"]
    one = "/api/v1/my-classes/{offering_id}/assessments/{assessment_id}"
    assert {path: set(methods) for path, methods in paths.items() if "assessment" in path or "marks" in path} == {
        "/api/v1/my-classes/{offering_id}/assessments": {"get", "post"},
        one: {"get", "patch", "delete"}, f"{one}/marks": {"patch"}, f"{one}/publish": {"post"},
        "/api/v1/my-marks": {"get"},
    }


def test_a_faculty_member_works_within_their_own_institution(client_for):
    user = member()
    client = client_for(user)
    names = ("listed", "create", "one", "update", "save_marks", "publish", "remove")
    calls = {name: patch.object(service, name, return_value={"called": name}).start() for name in names}
    try:
        responses = requests(client)
    finally:
        patch.stopall()
    assert [response.json()["called"] for response in responses] == list(names)
    assert [response.status_code for response in responses] == [200, 201, 200, 200, 200, 200, 200]
    for call in calls.values():
        signed_in = call.call_args.args[0]
        assert (signed_in["user_id"], signed_in["institution_id"]) == (user["user_id"], TENANT)
        assert call.call_args.args[1] == OFFERING
    for name in ("one", "update", "save_marks", "publish", "remove"):
        assert calls[name].call_args.args[2] == ASSESSMENT
    assert calls["publish"].call_args.args[3] == calls["remove"].call_args.args[3] == 2
    assert list(calls["save_marks"].call_args.args[3].marks.values()) == [Decimal("17.5")]


@pytest.mark.parametrize("user", [
    member("admin"), member("staff"), member("student"), member(permissions=()),
    member(permissions=("profile.own.read",)), {**member(), "status": "suspended"},
])
def test_everyone_else_is_refused_before_the_service(client_for, user):
    with patch.object(service, "_call") as called:
        assert {response.status_code for response in requests(client_for(user))} == {403}
    called.assert_not_called()


def test_a_student_reads_only_through_their_own_route(client_for):
    user = member("student", ("registration.own.read",))
    with patch.object(service, "own", return_value={"subjects": []}) as own:
        assert client_for(user).get("/api/v1/my-marks").json() == {"subjects": []}
    own.assert_called_once_with(user)


@pytest.mark.parametrize("change", [
    {"name": "  "}, {"name": "x" * 121}, {"kind": "final"}, {"held_on": "yesterday"}, {"maximum": 0},
    {"maximum": 1001}, {"maximum": "20"}, {"maximum": True}, {"maximum": 20.125}, {"maximum": None},
    {"pass_mark": 0}, {"pass_mark": 21}, {"created_by": STUDENT}, {"published_at": "2026-12-12"},
])
def test_an_assessment_has_a_name_a_kind_a_day_and_a_maximum(client_for, change):
    client = client_for(member())
    with patch.object(service, "_call") as called:
        assert client.post(CLASS, json={**DETAILS, **change}).status_code == 422
        assert client.patch(ONE, json={**DETAILS, "version": 1, **change}).status_code == 422
    called.assert_not_called()


@pytest.mark.parametrize("mark", [-1, 1001, 7.125, "17.5", "late", True, [5], {"score": 5}])
def test_a_mark_is_a_number_or_absent(client_for, mark):
    with patch.object(service, "_call") as called:
        body = {"version": 1, "marks": {STUDENT: mark}}
        assert client_for(member()).patch(f"{ONE}/marks", json=body).status_code == 422
    called.assert_not_called()


def test_a_mark_may_be_zero_absent_or_taken_back_and_names_its_version(client_for):
    client, url = client_for(member()), f"{ONE}/marks"
    with patch.object(service, "save_marks", return_value={}) as save:
        for body in ({"marks": {STUDENT: 5}}, {**MARKS, "version": 0}, {**MARKS, "marks": {}},
                     {**MARKS, "marks": {"not-a-uuid": 5}}, {**MARKS, "marks": {str(uuid4()): 5 for _ in range(1001)}}):
            assert client.patch(url, json=body).status_code == 422
        save.assert_not_called()
        for mark in (0, "absent", None):
            assert client.patch(url, json={"version": 1, "marks": {STUDENT: mark}}).status_code == 200
    assert [list(call.args[3].marks.values()) for call in save.call_args_list] == [[0], ["absent"], [None]]


def test_ids_and_versions_are_checked(client_for):
    client = client_for(member())
    with patch.object(service, "_call") as called:
        for url in ("/api/v1/my-classes/nope/assessments", f"{CLASS}/nope"):
            assert client.get(url).status_code == 422
        for query in ("", "?version=0", "?version=x", "?version=99999999999"):
            assert client.delete(f"{ONE}{query}").status_code == 422
        for body in ({}, {"version": 0}, {"version": 1, "marks": {}}):
            assert client.post(f"{ONE}/publish", json=body).status_code == 422
    called.assert_not_called()
