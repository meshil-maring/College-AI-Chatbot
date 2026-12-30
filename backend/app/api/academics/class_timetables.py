"""Class timetables: the college day, each section's week, and one's own classes."""

from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.security import get_current_user, require_institution_permission, require_institution_roles
from app.schemas.academics.class_timetables import (
    MAX_VERSION, CollegeHoliday, CollegeSchedule, TimetableDraft, TimetableVersion,
)
from app.services.academics import class_timetables as service


router = APIRouter(tags=["class-timetables"])
# Any active administrator or Faculty grant reaches these. The database admits only
# administrators with Academic Setup access, the section's Head of Department and, to
# read, its Class In-Charge.
_MAKER = require_institution_roles("admin", "faculty")
_ADMIN = require_institution_permission("courses.manage", "admin")
# The same members who reach My Classes.
_FACULTY = require_institution_permission("students.read", "faculty")
_SCHEDULE = "/college-schedule"
_SECTION = "/class-timetables/{section_id}"
_Version = Annotated[int, Query(ge=1, le=MAX_VERSION)]
# Any day of the week to read; this week without it.
_Day = Annotated[date | None, Query()]


@router.get(_SCHEDULE)
def college_schedule(user: dict = Depends(_MAKER)):
    return service.schedule(user)


@router.put(_SCHEDULE)
def save_college_schedule(body: CollegeSchedule, user: dict = Depends(_ADMIN)):
    return service.save_schedule(user, body)


@router.post(_SCHEDULE + "/holidays", status_code=201)
def add_college_holiday(body: CollegeHoliday, user: dict = Depends(_ADMIN)):
    return service.add_holiday(user, body)


@router.delete(_SCHEDULE + "/holidays/{holiday_id}")
def remove_college_holiday(holiday_id: UUID, user: dict = Depends(_ADMIN)):
    return service.remove_holiday(user, str(holiday_id))


@router.get("/class-timetables")
def class_timetables(user: dict = Depends(_MAKER)):
    return service.listed(user)


@router.get(_SECTION)
def class_timetable(section_id: UUID, user: dict = Depends(_MAKER)):
    return service.one(user, str(section_id))


@router.put(_SECTION + "/draft")
def save_timetable_draft(section_id: UUID, body: TimetableDraft, user: dict = Depends(_MAKER)):
    return service.save(user, str(section_id), body)


@router.post(_SECTION + "/publish")
def publish_timetable(section_id: UUID, body: TimetableVersion, user: dict = Depends(_MAKER)):
    return service.publish(user, str(section_id), body.version)


@router.delete(_SECTION + "/{timetable_id}")
def remove_timetable(section_id: UUID, timetable_id: UUID, version: _Version, user: dict = Depends(_MAKER)):
    return service.remove(user, str(section_id), str(timetable_id), version)


@router.get("/my-timetable")
def my_timetable(day: _Day = None, user: dict = Depends(get_current_user)):
    return service.student_week(user, day)


@router.get("/my-timetable/teaching")
def my_teaching_timetable(day: _Day = None, user: dict = Depends(_FACULTY)):
    return service.teaching_week(user, day)
