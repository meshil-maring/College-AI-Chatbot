"""What a Faculty member sees about themselves."""

from datetime import date
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel

from app.schemas.admin.member_profiles import MemberProfileView


class OwnResponsibility(BaseModel):
    """One current appointment: a department, a class section or a subject."""

    responsibility: Literal["head_of_department", "class_in_charge", "subject_coordinator"]
    target_code: str
    target_name: str
    # Class In-Charge only: batch, program, semester and term, as in My Classes.
    section: dict[str, Any] | None = None
    starts_on: date
    planned_end_on: date | None = None


class OwnMemberProfile(MemberProfileView):
    """The employee profile an administrator keeps, with the account's name and email."""

    institution_id: UUID
    name: str
    email: str | None = None
    # None until the database update that reads them has been applied.
    responsibilities: list[OwnResponsibility] | None = None
