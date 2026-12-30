"""Class timetable routes, through the real institution role and permission guard."""

from datetime import date
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
import pytest

from app.api.academics.class_timetables import router
from app.core.application_routes import register_feature_routes
from app.core.permission_defaults import DEFAULT_ROLE_PERMISSIONS
from app.services.academics import class_timetables as service
from ...auth_fixtures.institution_client import TENANT, institution_clients, member


SECTION, TIMETABLE, HOLIDAY, PERIOD, OFFERING = (str(uuid4()) for _ in range(5))
API = "/api/v1"
DAY, HOLIDAYS = f"{API}/college-schedule", f"{API}/college-schedule/holidays"
ONE = f"{API}/class-timetables/{SECTION}"
SCHEDULE = {
    "version": 0, "time_zone": "Asia/Kolkata", "working_days": [1, 2, 3, 4, 5, 6],
    "periods": [
        {"name": "Period 1", "starts_at": "09:00", "ends_at": "10:00"},
        {"name": "Break", "starts_at": "10:00", "ends_at": "10:15", "is_break": True},
    ],
}
FOUNDERS = {"name": "Founders Day", "starts_on": "2027-01-20", "ends_on": "2027-01-20"}
ENTRY = {"weekday": 1, "period_id": PERIOD, "academic_offering_id": OFFERING, "room": "Lab 1"}
DRAFT = {"version": 0, "starts_on": "2027-01-04", "entries": [ENTRY]}
ADMIN = member("admin", ("courses.manage",))


@pytest.fixture
def client_for():
    with institution_clients(router) as sign_in:
        yield sign_in


def college_day_changes(client):
    return [
        client.put(DAY, json=SCHEDULE), client.post(HOLIDAYS, json=FOUNDERS), client.delete(f"{HOLIDAYS}/{HOLIDAY}"),
    ]


def maker_requests(client):
    """Every route of the people who make timetables, called the way the page calls it."""
    return [
        client.get(DAY), client.get(f"{API}/class-timetables"), client.get(ONE), client.put(f"{ONE}/draft", json=DRAFT),
        client.post(f"{ONE}/publish", json={"version": 1}), client.delete(f"{ONE}/{TIMETABLE}?version=2"),
    ]


def test_routes_are_mounted_for_the_application():
    app = FastAPI()
    register_feature_routes(app)
    paths = app.openapi()["paths"]
    section = "/api/v1/class-timetables/{section_id}"
    assert {path: set(methods) for path, methods in paths.items() if "timetable" in path or "college-" in path} == {
        DAY: {"get", "put"}, HOLIDAYS: {"post"}, HOLIDAYS + "/{holiday_id}": {"delete"},
        "/api/v1/class-timetables": {"get"}, section: {"get"}, f"{section}/draft": {"put"},
        f"{section}/publish": {"post"}, section + "/{timetable_id}": {"delete"},
        "/api/v1/my-timetable": {"get"}, "/api/v1/my-timetable/teaching": {"get"},
    }


@pytest.mark.parametrize("user", [ADMIN, member("faculty")])
def test_administrators_and_faculty_reach_the_service_in_their_own_institution(client_for, user):
    names = ("schedule", "listed", "one", "save", "publish", "remove")
    calls = {name: patch.object(service, name, return_value={"called": name}).start() for name in names}
    try:
        responses = maker_requests(client_for(user))
    finally:
        patch.stopall()
    assert [(response.status_code, response.json()["called"]) for response in responses] == [(200, name) for name in names]
    for call in calls.values():
        signed_in = call.call_args.args[0]
        assert (signed_in["user_id"], signed_in["institution_id"]) == (user["user_id"], TENANT)
    assert calls["one"].call_args.args[1:] == (SECTION,)
    assert calls["publish"].call_args.args[1:] == (SECTION, 1)
    assert calls["remove"].call_args.args[1:] == (SECTION, TIMETABLE, 2)


def test_every_administrator_holds_the_permission_the_college_day_asks_for(client_for):
    user = member("admin", tuple(DEFAULT_ROLE_PERMISSIONS["admin"]))
    with patch.object(service, "save_schedule", return_value={}):
        assert client_for(user).put(DAY, json=SCHEDULE).status_code == 200


def test_only_an_administrator_with_academic_setup_changes_the_college_day(client_for):
    names = ("save_schedule", "add_holiday", "remove_holiday")
    with patch.multiple(service, **{name: lambda *_: {"done": True} for name in names}):
        assert [response.status_code for response in college_day_changes(client_for(ADMIN))] == [200, 201, 200]
    with patch.object(service, "_call") as called:
        for user in (member("admin"), member("admin", ("users.update",)), member("faculty", ("courses.manage",)),
                     member("staff", ("courses.manage",)), member("student")):
            assert {response.status_code for response in college_day_changes(client_for(user))} == {403}
    called.assert_not_called()


@pytest.mark.parametrize("user", [member("staff", ("courses.manage",)), member("student"), {**ADMIN, "status": "suspended"}])
def test_everyone_else_is_refused_before_the_service(client_for, user):
    with patch.object(service, "_call") as called:
        assert {response.status_code for response in maker_requests(client_for(user))} == {403}
    called.assert_not_called()


def test_a_teacher_and_a_student_read_their_own_week(client_for):
    teacher, student = member(permissions=("students.read",)), member("student", ("registration.own.read",))
    with patch.object(service, "teaching_week", return_value={}) as teaching, patch.object(service, "student_week", return_value={}) as own:
        assert client_for(teacher).get(f"{API}/my-timetable/teaching?day=2027-01-06").status_code == 200
        assert client_for(teacher).get(f"{API}/my-timetable/teaching").status_code == 200
        assert client_for(student).get(f"{API}/my-timetable?day=2027-01-06").status_code == 200
        assert client_for(student).get(f"{API}/my-timetable?day=soon").status_code == 422
    assert [call.args[1] for call in teaching.call_args_list] == [date(2027, 1, 6), None]
    own.assert_called_once_with(student, date(2027, 1, 6))


@pytest.mark.parametrize("user", [ADMIN, member("student", ("students.read",)), member("faculty"), member("staff", ("students.read",))])
def test_only_faculty_who_read_students_have_a_teaching_week(client_for, user):
    with patch.object(service, "_call") as called:
        assert client_for(user).get(f"{API}/my-timetable/teaching").status_code == 403
    called.assert_not_called()


@pytest.mark.parametrize("change", [
    {"version": -1}, {"version": None}, {"time_zone": " "}, {"working_days": []}, {"working_days": [0]},
    {"working_days": [8]}, {"working_days": [1, 1]}, {"working_days": ["1"]}, {"periods": []}, {"today": "2027-01-01"},
    {"periods": [{"name": "Break", "starts_at": "10:00", "ends_at": "10:15", "is_break": True}]},
    {"periods": [{"name": " ", "starts_at": "09:00", "ends_at": "10:00"}]},
    {"periods": [{"name": "Period 1", "starts_at": "9:00", "ends_at": "10:00"}]},
    {"periods": [{"name": "Period 1", "starts_at": "24:00", "ends_at": "25:00"}]},
    {"periods": [{"name": "Period 1", "starts_at": "10:00", "ends_at": "10:00"}]},
    {"periods": [{"name": "A", "starts_at": "09:30", "ends_at": "10:30"}, {"name": "B", "starts_at": "09:00", "ends_at": "10:00"}]},
    {"periods": [{"name": n, "starts_at": f"{h}:00", "ends_at": f"{h}:30", "period_id": PERIOD} for n, h in (("A", "09"), ("B", "10"))]},
    {"periods": [{"name": "A", "starts_at": f"{n:02}:00", "ends_at": f"{n:02}:30"} for n in range(21)]},
])
def test_a_college_day_has_periods_that_follow_one_another(client_for, change):
    with patch.object(service, "_call") as called:
        assert client_for(ADMIN).put(DAY, json={**SCHEDULE, **change}).status_code == 422
    called.assert_not_called()


@pytest.mark.parametrize("change", [
    {"name": ""}, {"starts_on": "soon"}, {"ends_on": "2027-01-19"}, {"ends_on": "2027-06-01"}, {"added_by": SECTION},
])
def test_a_holiday_has_a_name_and_days_in_order(client_for, change):
    with patch.object(service, "_call") as called:
        assert client_for(ADMIN).post(HOLIDAYS, json={**FOUNDERS, **change}).status_code == 422
    called.assert_not_called()


@pytest.mark.parametrize("body", [
    {"starts_on": None}, {"version": -1}, {"entries": None}, {"entries": [ENTRY, ENTRY]}, {"entries": [{**ENTRY, "weekday": 8}]},
    {"entries": [{**ENTRY, "weekday": True}]}, {"entries": [{**ENTRY, "period_id": "first"}]}, {"entries": [{**ENTRY, "room": "x" * 61}]},
    {"entries": [{**ENTRY, "for_group": "yes"}]}, {"entries": [{**ENTRY, "faculty_user_id": SECTION}]},
    {"entries": [{**ENTRY, "academic_offering_id": str(uuid4())} for _ in range(501)]}, {"published_at": "2027-01-04"},
])
def test_a_draft_lists_each_class_once(client_for, body):
    with patch.object(service, "_call") as called:
        assert client_for(ADMIN).put(f"{ONE}/draft", json={**DRAFT, **body}).status_code == 422
    called.assert_not_called()


def test_a_draft_may_be_empty_and_ids_and_versions_are_checked(client_for):
    client = client_for(ADMIN)
    with patch.object(service, "save", return_value={}):
        assert client.put(f"{ONE}/draft", json={**DRAFT, "entries": []}).status_code == 200
    with patch.object(service, "_call") as called:
        assert client.get(f"{API}/class-timetables/nope").status_code == 422
        assert client.delete(f"{HOLIDAYS}/nope").status_code == 422
        for query in ("", "?version=0", "?version=x"):
            assert client.delete(f"{ONE}/{TIMETABLE}{query}").status_code == 422
        for body in ({}, {"version": -1}, {"version": 1, "starts_on": "2027-01-04"}):
            assert client.post(f"{ONE}/publish", json=body).status_code == 422
    called.assert_not_called()
