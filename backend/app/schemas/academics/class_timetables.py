"""Class timetable request bodies.

The browser sends the whole college day, or the whole week of a section. The database
decides who may write, and whether a subject, a period or a teacher is free.
"""

from datetime import date, time
from typing import Annotated
from uuid import UUID

from pydantic import Field, StrictBool, StringConstraints, field_validator, model_validator

from app.schemas.academics.academic_setup import AcademicModel


MAX_VERSION = 1_000_000
# Far above any college; they only stop an absurd request.
_MAX_PERIODS = 20
_MAX_ENTRIES = 500
_LONGEST_HOLIDAY = 120

Weekday = Annotated[int, Field(strict=True, ge=1, le=7)]
# 0 is "nothing saved yet".
_Version = Annotated[int, Field(ge=0, le=MAX_VERSION)]
_ClockTime = Annotated[str, StringConstraints(pattern=r"^([01][0-9]|2[0-3]):[0-5][0-9]$")]


def _name(longest: int):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=longest)]


class CollegePeriod(AcademicModel):
    # A period that is already there keeps its place in the timetables.
    period_id: UUID | None = None
    name: _name(40)
    starts_at: _ClockTime
    ends_at: _ClockTime
    is_break: StrictBool = False

    @model_validator(mode="after")
    def ends_after_it_starts(self):
        if time.fromisoformat(self.ends_at) <= time.fromisoformat(self.starts_at):
            raise ValueError("A period must end after it starts")
        return self


class CollegeSchedule(AcademicModel):
    version: _Version
    time_zone: _name(64)
    working_days: Annotated[list[Weekday], Field(min_length=1, max_length=7)]
    periods: Annotated[list[CollegePeriod], Field(min_length=1, max_length=_MAX_PERIODS)]

    @field_validator("working_days")
    @classmethod
    def each_day_once(cls, days: list[int]) -> list[int]:
        if len(set(days)) != len(days):
            raise ValueError("List each working day once")
        return days

    @model_validator(mode="after")
    def periods_follow_one_another(self):
        known = [period.period_id for period in self.periods if period.period_id]
        if len(set(known)) != len(known):
            raise ValueError("List each period once")
        ordered = sorted(self.periods, key=lambda period: period.starts_at)
        if any(later.starts_at < earlier.ends_at for earlier, later in zip(ordered, ordered[1:])):
            raise ValueError("Periods cannot overlap")
        if all(period.is_break for period in self.periods):
            raise ValueError("Add at least one period for classes")
        return self


class CollegeHoliday(AcademicModel):
    name: _name(80)
    starts_on: date
    ends_on: date

    @model_validator(mode="after")
    def ends_on_or_after_it_starts(self):
        if not 0 <= (self.ends_on - self.starts_on).days <= _LONGEST_HOLIDAY:
            raise ValueError("A holiday ends on or after its first day, within 120 days")
        return self


class TimetableEntry(AcademicModel):
    weekday: Weekday
    period_id: UUID
    academic_offering_id: UUID
    room: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] | None = None
    # Only a part of the section has this class, as when it is split for a practical.
    for_group: StrictBool = False


class TimetableVersion(AcademicModel):
    # The version the member saw, so nobody saves over someone else's change.
    version: _Version


class TimetableDraft(TimetableVersion):
    starts_on: date
    entries: Annotated[list[TimetableEntry], Field(max_length=_MAX_ENTRIES)]

    @model_validator(mode="after")
    def a_subject_is_once_in_a_period(self):
        places = [(entry.weekday, entry.period_id, entry.academic_offering_id) for entry in self.entries]
        if len(set(places)) != len(places):
            raise ValueError("A subject can be in a period only once")
        return self
