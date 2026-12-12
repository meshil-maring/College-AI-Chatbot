"""A Faculty member's own profile and their institution's notices. Reads only."""

from fastapi import APIRouter, Depends, Query

from app.core.security import require_institution_permission
from app.schemas.members.own_profile import OwnMemberProfile
from app.schemas.students.student_notices import StudentNoticeList
from app.services.members import own_profile
from app.services.students import student_notices


# The guards pin the member and their institution, so no request names either.
router = APIRouter(prefix="/members/me", tags=["members"])


@router.get("/profile", response_model=OwnMemberProfile)
def my_profile(
    member: dict = Depends(require_institution_permission("profile.own.read", "faculty")),
) -> OwnMemberProfile:
    return own_profile.get_own_profile(member)


@router.get("/notices", response_model=StudentNoticeList)
def my_notices(
    limit: int = Query(
        student_notices.DEFAULT_NOTICE_LIMIT, ge=1, le=student_notices.MAX_NOTICE_LIMIT,
        description="Maximum number of notices to return",
    ),
    member: dict = Depends(require_institution_permission("notices.read", "faculty")),
) -> StudentNoticeList:
    """Published, unexpired notices: pinned first, then newest."""
    return student_notices.get_member_notices(member, limit=limit)
