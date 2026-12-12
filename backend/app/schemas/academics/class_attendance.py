"""Class attendance request bodies.

The browser names the day, which class of that day it is, and each student's
mark. The database decides who may write, for which days and which students.
"""

from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field

from app.schemas.academics.academic_setup import AcademicModel


Mark = Literal["present", "absent", "late", "on_duty"]
# Far above any class or day; they only stop an absurd request.
_MAX_STUDENTS = 1000
_MAX_CLASSES_A_DAY = 50
MAX_VERSION = 1_000_000


class ClassMarks(AcademicModel):
    held_on: date
    class_number: Annotated[int, Field(ge=1, le=_MAX_CLASSES_A_DAY)]
    marks: Annotated[dict[UUID, Mark], Field(min_length=1, max_length=_MAX_STUDENTS)]


class ClassMarkCorrections(AcademicModel):
    # The version the corrections were made on, so nobody saves over someone else's.
    version: Annotated[int, Field(ge=1, le=MAX_VERSION)]
    # Only the marks that change. Null takes one back from someone who joined later.
    marks: Annotated[dict[UUID, Mark | None], Field(min_length=1, max_length=_MAX_STUDENTS)]
