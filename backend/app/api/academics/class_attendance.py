"""Class attendance: the register of a Faculty member's class, and a student's own record."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.security import get_current_user, require_institution_permission
from app.schemas.academics.class_attendance import MAX_VERSION, ClassMarkCorrections, ClassMarks
from app.services.academics import class_attendance as service


router = APIRouter(tags=["class-attendance"])
# The same members who reach My Classes. The database opens only their own classes
# and decides who may mark or correct one, and for which days.
_FACULTY = require_institution_permission("students.read", "faculty")
_CLASS = "/my-classes/{offering_id}/attendance"
_OWN = "/my-attendance"


@router.get(_CLASS)
def class_register(offering_id: UUID, user: dict = Depends(_FACULTY)):
    return service.register(user, str(offering_id))


@router.post(_CLASS, status_code=201)
def mark_class(offering_id: UUID, body: ClassMarks, user: dict = Depends(_FACULTY)):
    return service.mark(user, str(offering_id), body)


@router.get(_CLASS + "/{session_id}")
def class_held(offering_id: UUID, session_id: UUID, user: dict = Depends(_FACULTY)):
    return service.held(user, str(offering_id), str(session_id))


@router.patch(_CLASS + "/{session_id}")
def correct_class(offering_id: UUID, session_id: UUID, body: ClassMarkCorrections, user: dict = Depends(_FACULTY)):
    return service.correct(user, str(offering_id), str(session_id), body)


@router.delete(_CLASS + "/{session_id}")
def remove_class(
    offering_id: UUID, session_id: UUID, version: Annotated[int, Query(ge=1, le=MAX_VERSION)],
    user: dict = Depends(_FACULTY),
):
    return service.remove(user, str(offering_id), str(session_id), version)


@router.get(_OWN)
def my_attendance(user: dict = Depends(get_current_user)):
    return service.own(user)


@router.get(_OWN + "/{offering_id}")
def my_subject_attendance(offering_id: UUID, user: dict = Depends(get_current_user)):
    return service.own_subject(user, str(offering_id))
