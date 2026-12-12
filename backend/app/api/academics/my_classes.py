"""A Faculty member's own classes, sections and student lists. Reads only."""

from uuid import UUID

from fastapi import APIRouter, Depends

from app.core.security import require_institution_permission
from app.services.academics import my_classes as service


router = APIRouter(prefix="/my-classes", tags=["my-classes"])
# Any active Faculty grant that may read students reaches the service; the
# database opens only the member's own classes and sections.
_FACULTY = require_institution_permission("students.read", "faculty")


@router.get("")
def my_classes(user: dict = Depends(_FACULTY)):
    return service.overview(user)


@router.get("/sections/{section_id}")
def my_class_section(section_id: UUID, user: dict = Depends(_FACULTY)):
    return service.section(user, str(section_id))


@router.get("/{offering_id}")
def my_class(offering_id: UUID, user: dict = Depends(_FACULTY)):
    return service.subject_class(user, str(offering_id))
