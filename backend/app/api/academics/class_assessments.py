"""Class assessments: the marks of a Faculty member's class, and a student's own."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from app.core.security import get_current_user, require_institution_permission
from app.schemas.academics.class_assessments import (
    MAX_VERSION, AssessmentDetails, AssessmentMarks, AssessmentUpdate, AssessmentVersion,
)
from app.services.academics import class_assessments as service


router = APIRouter(tags=["class-assessments"])
# The same members who reach My Classes. The database opens only their own classes
# and decides who may enter, publish or correct marks, and until when.
_FACULTY = require_institution_permission("students.read", "faculty")
_CLASS = "/my-classes/{offering_id}/assessments"
_ONE = _CLASS + "/{assessment_id}"


@router.get(_CLASS)
def class_assessments(offering_id: UUID, user: dict = Depends(_FACULTY)):
    return service.listed(user, str(offering_id))


@router.post(_CLASS, status_code=201)
def add_assessment(offering_id: UUID, body: AssessmentDetails, user: dict = Depends(_FACULTY)):
    return service.create(user, str(offering_id), body)


@router.get(_ONE)
def class_assessment(offering_id: UUID, assessment_id: UUID, user: dict = Depends(_FACULTY)):
    return service.one(user, str(offering_id), str(assessment_id))


@router.patch(_ONE)
def change_assessment(
    offering_id: UUID, assessment_id: UUID, body: AssessmentUpdate, user: dict = Depends(_FACULTY),
):
    return service.update(user, str(offering_id), str(assessment_id), body)


@router.patch(_ONE + "/marks")
def save_marks(offering_id: UUID, assessment_id: UUID, body: AssessmentMarks, user: dict = Depends(_FACULTY)):
    return service.save_marks(user, str(offering_id), str(assessment_id), body)


@router.post(_ONE + "/publish")
def publish_marks(offering_id: UUID, assessment_id: UUID, body: AssessmentVersion, user: dict = Depends(_FACULTY)):
    return service.publish(user, str(offering_id), str(assessment_id), body.version)


@router.delete(_ONE)
def remove_assessment(
    offering_id: UUID, assessment_id: UUID, version: Annotated[int, Query(ge=1, le=MAX_VERSION)],
    user: dict = Depends(_FACULTY),
):
    return service.remove(user, str(offering_id), str(assessment_id), version)


@router.get("/my-marks")
def my_marks(user: dict = Depends(get_current_user)):
    return service.own(user)
