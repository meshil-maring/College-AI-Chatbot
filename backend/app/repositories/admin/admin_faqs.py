"""Admin reads and writes of the ``faqs`` table."""

from datetime import datetime, timezone
from uuid import UUID

from supabase import Client

from app.schemas.admin.admin import FaqCreate, FaqUpdate

FAQ_COLUMNS = (
    "faq_id, institution_id, category, question, answer, display_order, "
    "is_active, is_published, created_at, updated_at"
)


def list_faqs(
    client: Client,
    institution_id: UUID | None | str = None,
    category: str | None = None,
    include_inactive: bool = False,
    limit: int = 200,
) -> list[dict]:
    """List FAQs by display order, then oldest first, so that a change moves none of them.

    When ``institution_id`` is None both global and per-institution FAQs are
    returned (the caller filters as needed).
    """
    query = client.table("faqs").select(FAQ_COLUMNS)
    if institution_id is not None:
        query = query.eq("institution_id", str(institution_id))
    if category is not None:
        query = query.eq("category", category)
    if not include_inactive:
        query = query.eq("is_active", True)
    response = query.order("display_order").order("created_at").limit(limit).execute()
    return response.data


def get_faq(client: Client, faq_id: UUID | str) -> dict | None:
    """Return one FAQ row, or None when it does not exist."""
    response = (
        client.table("faqs")
        .select(FAQ_COLUMNS)
        .eq("faq_id", str(faq_id))
        .maybe_single()
        .execute()
    )
    if response is None:
        return None
    return response.data


def create_faq(client: Client, payload: FaqCreate) -> dict:
    """Insert a new FAQ row and return it."""
    row = payload.model_dump(mode="json")
    response = client.table("faqs").insert(row).execute()
    return response.data[0]


def update_faq(client: Client, faq_id: UUID | str, payload: FaqUpdate) -> dict | None:
    """Apply a partial update to a FAQ and return the updated row."""
    fields = payload.model_dump(mode="json", exclude_unset=True)
    if not fields:
        raise ValueError("FAQ update payload is empty")
    # The table does not set this itself, and mark_published compares it.
    fields["updated_at"] = datetime.now(timezone.utc).isoformat()
    response = (
        client.table("faqs").update(fields).eq("faq_id", str(faq_id)).execute()
    )
    return response.data[0] if response.data else None


def mark_published(client: Client, faq: dict) -> dict | None:
    """Mark ``faq`` as published, or return None when it has changed since it was read."""
    response = (
        client.table("faqs")
        .update({"is_published": True})
        .eq("faq_id", faq["faq_id"])
        .eq("updated_at", faq["updated_at"])
        .execute()
    )
    return response.data[0] if response.data else None


def delete_faq(client: Client, faq_id: UUID | str) -> None:
    """Delete a FAQ row."""
    client.table("faqs").delete().eq("faq_id", str(faq_id)).execute()
