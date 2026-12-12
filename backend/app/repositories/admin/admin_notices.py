"""Admin reads and writes of the ``notices`` table.

What students and Faculty read is ``student_content.list_published_notices``.
"""

from uuid import UUID

from supabase import Client

from app.schemas.admin.admin import NoticeCreate, NoticeUpdate

NOTICE_COLUMNS = (
    "notice_id, institution_id, title, content, category, priority, "
    "is_active, is_published, is_pinned, published_at, expires_at, created_by, "
    "created_at, updated_at"
)


def list_notices(
    client: Client,
    institution_id: UUID | None | str = None,
    category: str | None = None,
    include_inactive: bool = False,
    limit: int = 200,
) -> list[dict]:
    """List notices pinned-first, then by publication date (newest first)."""
    query = client.table("notices").select(NOTICE_COLUMNS)
    if institution_id is not None:
        query = query.eq("institution_id", str(institution_id))
    if category is not None:
        query = query.eq("category", category)
    if not include_inactive:
        query = query.eq("is_active", True)
    response = (
        query.order("is_pinned", desc=True)
        .order("published_at", desc=True)
        .limit(limit)
        .execute()
    )
    return response.data


def get_notice(client: Client, notice_id: UUID | str) -> dict | None:
    """Return one notice row, or None when it does not exist."""
    response = (
        client.table("notices")
        .select(NOTICE_COLUMNS)
        .eq("notice_id", str(notice_id))
        .maybe_single()
        .execute()
    )
    # maybe_single() answers None, not an empty response, when no row matches.
    return None if response is None else response.data


def create_notice(
    client: Client,
    payload: NoticeCreate,
    created_by_user_id: UUID | str | None = None,
) -> dict:
    """Insert a new notice row and return it."""
    row = payload.model_dump(mode="json")
    if created_by_user_id is not None:
        row["created_by"] = str(created_by_user_id)
    response = client.table("notices").insert(row).execute()
    return response.data[0]


def update_notice(
    client: Client,
    notice_id: UUID | str,
    payload: NoticeUpdate,
) -> dict | None:
    """Apply a partial update to a notice and return the updated row."""
    fields = payload.model_dump(mode="json", exclude_unset=True)
    if not fields:
        raise ValueError("notice update payload is empty")
    response = (
        client.table("notices")
        .update(fields)
        .eq("notice_id", str(notice_id))
        .execute()
    )
    return response.data[0] if response.data else None


def delete_notice(client: Client, notice_id: UUID | str) -> None:
    """Delete a notice row."""
    client.table("notices").delete().eq("notice_id", str(notice_id)).execute()
