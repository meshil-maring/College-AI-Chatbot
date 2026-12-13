"""Phase Admin-2 tests for the admin knowledge repository."""

from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.repositories.admin import admin_knowledge as repo
from app.schemas.admin.admin import KnowledgeSourceCreate, KnowledgeSourceUpdate

INSTITUTION_ID = uuid4()
KS_ID = uuid4()


def _ks_create_payload() -> KnowledgeSourceCreate:
    return KnowledgeSourceCreate(
        institution_id=INSTITUTION_ID,
        source_type="handbook",
        title="Student Handbook",
    )


def test_create_knowledge_source_inserts_serialized_row() -> None:
    client = MagicMock()
    client.table.return_value.insert.return_value.execute.return_value.data = [
        {"knowledge_source_id": str(KS_ID)}
    ]

    row = repo.create_knowledge_source(client, _ks_create_payload(), uuid4())

    assert row == {"knowledge_source_id": str(KS_ID)}
    client.table.assert_called_once_with("knowledge_sources")
    inserted = client.table.return_value.insert.call_args.args[0]
    assert inserted["institution_id"] == str(INSTITUTION_ID)
    assert inserted["title"] == "Student Handbook"
    assert inserted["lifecycle_status"] == "draft"
    assert "created_by_user_id" in inserted


def test_list_knowledge_sources_filters_by_institution() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value.eq.return_value
    chain.order.return_value.limit.return_value.execute.return_value.data = [
        {"knowledge_source_id": str(KS_ID)}
    ]

    rows = repo.list_knowledge_sources(client, INSTITUTION_ID)

    assert rows == [{"knowledge_source_id": str(KS_ID)}]
    client.table.assert_called_once_with("knowledge_sources")
    client.table.return_value.select.return_value.eq.assert_called_once_with(
        "institution_id", str(INSTITUTION_ID)
    )


def test_list_knowledge_sources_can_exclude_archived() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value.eq.return_value
    chain.in_.return_value.order.return_value.limit.return_value.execute.return_value.data = []

    rows = repo.list_knowledge_sources(client, INSTITUTION_ID, include_archived=False)

    assert rows == []
    chain.in_.assert_called_once_with(
        "lifecycle_status",
        ["draft", "under_review", "approved", "published"],
    )


def test_get_knowledge_source_detail_returns_row_or_none() -> None:
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value.execute.return_value.data = {
        "knowledge_source_id": str(KS_ID)
    }

    row = repo.get_knowledge_source_detail(client, KS_ID)

    assert row == {"knowledge_source_id": str(KS_ID)}
    client.table.return_value.select.return_value.eq.assert_called_once_with(
        "knowledge_source_id", str(KS_ID)
    )


def test_update_knowledge_source_sends_only_set_fields() -> None:
    client = MagicMock()
    client.table.return_value.update.return_value.eq.return_value.execute.return_value.data = [
        {"lifecycle_status": "published"}
    ]

    row = repo.update_knowledge_source(
        client, KS_ID, KnowledgeSourceUpdate(lifecycle_status="published")
    )

    assert row == {"lifecycle_status": "published"}
    client.table.return_value.update.assert_called_once_with(
        {"lifecycle_status": "published"}
    )
    client.table.return_value.update.return_value.eq.assert_called_once_with(
        "knowledge_source_id", str(KS_ID)
    )


def test_update_knowledge_source_rejects_empty_payload() -> None:
    client = MagicMock()

    with pytest.raises(ValueError, match="empty"):
        repo.update_knowledge_source(client, KS_ID, KnowledgeSourceUpdate())

    client.table.assert_not_called()
