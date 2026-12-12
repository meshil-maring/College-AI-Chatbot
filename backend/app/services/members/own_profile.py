"""A Faculty member's own employee profile, as their administrator recorded it.

The route pins the signed-in member and their institution; nothing else chooses
whose profile is read. This reuses the administrator's read for that one member
and adds their name, email and current responsibilities. Reads only.
"""

from typing import Any
from uuid import UUID

from app.core.errors import AppError
from app.db.supabase import get_admin_client
from app.repositories.admin import admin_memberships as membership_repo
from app.repositories.admin import member_responsibilities as responsibility_repo
from app.schemas.members.own_profile import OwnMemberProfile, OwnResponsibility
from app.services.admin import member_profiles

# The my_responsibilities migration has not been applied to this database yet.
_NOT_INSTALLED = frozenset({"42883", "PGRST202"})


def get_own_profile(member: dict[str, Any]) -> OwnMemberProfile:
    user_id, institution_id = UUID(str(member["user_id"])), UUID(str(member["institution_id"]))
    profile = member_profiles.get_profile(institution_id, user_id)
    client = get_admin_client()
    account = membership_repo.get_user(client, user_id) or {}
    return OwnMemberProfile(
        **profile.model_dump(),
        institution_id=institution_id,
        name=" ".join(part for part in (account.get("first_name"), account.get("last_name")) if part),
        email=account.get("email"),
        responsibilities=_responsibilities(client, institution_id, user_id),
    )


def _responsibilities(client, institution_id: UUID, user_id: UUID) -> list[OwnResponsibility] | None:
    """Current appointments, or None where the database cannot list them yet."""
    try:
        rows = responsibility_repo.list_own(client, actor_id=user_id, institution_id=institution_id)
    except Exception as exc:
        if str(getattr(exc, "code", "")) in _NOT_INSTALLED:
            return None
        raise AppError("Your profile could not be loaded. Try again.", 502, "OWN_PROFILE_UNAVAILABLE") from exc
    return [OwnResponsibility.model_validate(row) for row in rows]
