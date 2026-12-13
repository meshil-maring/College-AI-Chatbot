"""Admin notice service.

Publishing shows a notice to the institution's students and Faculty, who read it
through ``app.services.students.student_notices``, and to nobody else. Unlike an
FAQ, a notice is never copied into the AI Assistant's sources, which anyone can
ask about. A copy made before this rule is removed with the next change.
"""

from datetime import datetime, timezone
from uuid import UUID

from app.core.errors import AppError
from app.db.supabase import get_admin_client
from app.repositories.admin import admin_notices as notice_repo
from app.schemas.admin.admin import NoticeCreate, NoticeUpdate
from app.services.knowledge.canonical_text import remove_canonical_text_record


def notice_marker(notice_id: UUID | str) -> str:
    """The version label that linked a notice to its old AI copy."""
    return f"notice:{notice_id}"


def _existing(db, notice_id: UUID | str) -> dict:
    notice = notice_repo.get_notice(db, notice_id)
    if notice is None:
        raise AppError("Notice not found", status_code=404, code="NOTICE_NOT_FOUND")
    return notice


def _with_publication(notice: dict, payload: NoticeUpdate) -> NoticeUpdate:
    """Add what publishing changes besides the flag itself.

    Readers list active, published notices, newest publication first. A notice
    that is already shown to them keeps its date; a draft has none.
    """
    if payload.is_published is False:
        return payload.model_copy(update={"published_at": None})
    if payload.is_published and not (notice["is_active"] and notice["is_published"]):
        return payload.model_copy(
            update={"is_active": True, "published_at": datetime.now(timezone.utc)}
        )
    return payload


def list_notices(
    institution_id: UUID | str | None = None,
    category: str | None = None,
    include_inactive: bool = False,
    limit: int = 200,
) -> list[dict]:
    db = get_admin_client()
    return notice_repo.list_notices(
        db,
        institution_id=institution_id,
        category=category,
        include_inactive=include_inactive,
        limit=limit,
    )


def get_notice(notice_id: UUID | str) -> dict:
    return _existing(get_admin_client(), notice_id)


def create_notice(payload: NoticeCreate, actor_user_id: UUID | str) -> dict:
    """Create a draft; nobody but administrators sees it until it is published."""
    db = get_admin_client()
    return notice_repo.create_notice(db, payload, created_by_user_id=actor_user_id)


def update_notice(notice_id: UUID | str, payload: NoticeUpdate) -> dict:
    """Change, publish or unpublish a notice."""
    db = get_admin_client()
    notice = _existing(db, notice_id)
    updated = notice_repo.update_notice(db, notice_id, _with_publication(notice, payload))
    if updated is None:
        raise AppError("Notice not found", status_code=404, code="NOTICE_NOT_FOUND")
    remove_canonical_text_record(notice_marker(notice_id), client=db)
    return updated


def delete_notice(notice_id: UUID | str) -> dict:
    """Delete the notice and any old AI copy of it."""
    db = get_admin_client()
    notice = _existing(db, notice_id)
    notice_repo.delete_notice(db, notice_id)
    remove_canonical_text_record(notice_marker(notice_id), client=db)
    return notice
