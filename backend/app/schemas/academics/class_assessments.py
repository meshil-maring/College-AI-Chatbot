"""Class assessment request bodies.

The browser names an assessment (a test, an assignment or a practical) and sends each
student's mark. The database decides who may write, and whether a mark fits the maximum.
"""

from datetime import date
from decimal import Decimal
from typing import Annotated, Any, Literal
from uuid import UUID

from pydantic import BeforeValidator, Field, StringConstraints, model_validator

from app.schemas.academics.academic_setup import AcademicModel


AssessmentKind = Literal["test", "assignment", "practical"]
# Far above any class; it only stops an absurd request.
_MAX_STUDENTS = 1000
_HIGHEST_MARK = 1000
MAX_VERSION = 1_000_000


def _a_number(value: Any) -> Any:
    """Refuse text and true/false, which would otherwise be read as a number."""
    if isinstance(value, (bool, str)):
        raise ValueError("Enter a number")
    return value


_Number = Annotated[Decimal, BeforeValidator(_a_number)]
_Score = Annotated[_Number, Field(ge=0, le=_HIGHEST_MARK, decimal_places=2)]
_AboveZero = Annotated[_Number, Field(gt=0, le=_HIGHEST_MARK, decimal_places=2)]
_Version = Annotated[int, Field(ge=1, le=MAX_VERSION)]


class AssessmentDetails(AcademicModel):
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
    kind: AssessmentKind
    held_on: date
    maximum: _AboveZero
    # Below it a mark is pointed out. It blocks nothing.
    pass_mark: _AboveZero | None = None

    @model_validator(mode="after")
    def pass_mark_is_within_the_maximum(self):
        if self.pass_mark is not None and self.pass_mark > self.maximum:
            raise ValueError("The pass mark cannot be above the maximum")
        return self


class AssessmentVersion(AcademicModel):
    # The version the member saw, so nobody saves over someone else's change.
    version: _Version


class AssessmentUpdate(AssessmentDetails):
    version: _Version


class AssessmentMarks(AssessmentVersion):
    # Only the marks that change: a number, "absent", or null to take one back.
    marks: Annotated[
        dict[UUID, _Score | Literal["absent"] | None], Field(min_length=1, max_length=_MAX_STUDENTS)
    ]
