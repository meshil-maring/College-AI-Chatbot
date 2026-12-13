"""Admin FAQ service.

Publishing gives an FAQ to the AI Assistant, which anyone can ask: its text is
copied into the AI sources (``knowledge.canonical_text``). The
copy takes seconds and can fail, so the old copy goes before anything changes,
and an FAQ is marked as published only once its new copy is complete and nobody
changed the FAQ meanwhile. "Published" therefore means that the AI Assistant
gives this answer, and a draft is never given.
"""

import logging
from uuid import UUID

from app.core.errors import AppError
from app.db.supabase import get_admin_client
from app.repositories.admin import admin_faqs as faq_repo
from app.schemas.admin.admin import FaqCreate, FaqUpdate
from app.services.admin.admin_documents import delete_document
from app.services.knowledge.canonical_text import (
    remove_canonical_text_record,
    sync_canonical_text_record,
)

logger = logging.getLogger(__name__)

FAQ_SOURCE_TYPE = "faq"
FAQ_KS_TITLE = "Frequently Asked Questions"


def faq_marker(faq_id: UUID | str) -> str:
    """The version-label marker that links a FAQ to its synthetic document."""
    return f"faq:{faq_id}"


def render_faq_canonical_text(faq: dict) -> str:
    """Render the canonical retrieval text for a FAQ record."""
    category = (faq.get("category") or "general").strip()
    question = (faq.get("question") or "").strip()
    answer = (faq.get("answer") or "").strip()
    return f"FAQ [{category}] {question}\n{answer}"


def _not_found() -> AppError:
    return AppError("FAQ not found", status_code=404, code="FAQ_NOT_FOUND")


def _existing(db, faq_id: UUID | str) -> dict:
    faq = faq_repo.get_faq(db, faq_id)
    if faq is None:
        raise _not_found()
    return faq


def _save(db, faq_id: UUID | str, payload: FaqUpdate) -> dict:
    updated = faq_repo.update_faq(db, faq_id, payload)
    if updated is None:
        raise _not_found()
    return updated


def _give_to_assistant(db, draft: dict, actor_user_id: UUID | str) -> dict:
    """Copy a saved draft into the AI sources, then mark it as published."""
    faq_id = draft["faq_id"]
    try:
        copy = sync_canonical_text_record(
            institution_id=draft.get("institution_id"),
            source_type=FAQ_SOURCE_TYPE,
            knowledge_source_title=FAQ_KS_TITLE,
            marker=faq_marker(faq_id),
            canonical_text=render_faq_canonical_text(draft),
            actor_user_id=actor_user_id,
        )
        published = faq_repo.mark_published(db, draft)
    except Exception as exc:
        # An incomplete copy is never retrieved, and the next publication replaces it.
        logger.exception("FAQ was not copied into the AI sources (faq_id=%s)", faq_id)
        raise AppError(
            "The FAQ is saved as a draft, because it could not be added to the AI "
            "Assistant. Try publishing it again.",
            status_code=502,
            code="RAG_SYNC_FAILED",
        ) from exc
    if published is None:
        # Someone changed or deleted the FAQ meanwhile, so this copy is out of date.
        delete_document(copy["document_id"], client=db)
        raise AppError(
            "The FAQ was changed or deleted while it was being published. Check the "
            "list, then try again.",
            status_code=409,
            code="FAQ_CHANGED",
        )
    return published


def list_faqs(
    institution_id: UUID | str | None = None,
    category: str | None = None,
    include_inactive: bool = False,
    limit: int = 200,
) -> list[dict]:
    db = get_admin_client()
    return faq_repo.list_faqs(
        db,
        institution_id=institution_id,
        category=category,
        include_inactive=include_inactive,
        limit=limit,
    )


def get_faq(faq_id: UUID | str) -> dict:
    return _existing(get_admin_client(), faq_id)


def create_faq(payload: FaqCreate, actor_user_id: UUID | str) -> dict:
    """Create a draft; the AI Assistant does not know it until it is published."""
    return faq_repo.create_faq(get_admin_client(), payload)


def update_faq(faq_id: UUID | str, payload: FaqUpdate, actor_user_id: UUID | str) -> dict:
    """Change, publish or unpublish an FAQ."""
    db = get_admin_client()
    faq = _existing(db, faq_id)
    if payload.is_published:
        payload = payload.model_copy(update={"is_active": True})
    wanted = faq | payload.model_dump(exclude_none=True)
    remove_canonical_text_record(faq_marker(faq_id), client=db)
    if not (wanted.get("is_active") and wanted.get("is_published")):
        return _save(db, faq_id, payload)
    draft = _save(db, faq_id, payload.model_copy(update={"is_published": False}))
    return _give_to_assistant(db, draft, actor_user_id)


def delete_faq(faq_id: UUID | str) -> dict:
    """Take the FAQ away from the AI Assistant, then delete it."""
    db = get_admin_client()
    faq = _existing(db, faq_id)
    remove_canonical_text_record(faq_marker(faq_id), client=db)
    faq_repo.delete_faq(db, faq_id)
    return faq


def publish_faq(faq_id: UUID | str, actor_user_id: UUID | str) -> dict:
    """Publish an FAQ; the same as changing ``is_published`` to true."""
    return update_faq(faq_id, FaqUpdate(is_published=True), actor_user_id)
