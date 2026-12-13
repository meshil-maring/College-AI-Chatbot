"""The admin reads and writes of the faqs table."""

from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.repositories.admin import admin_faqs as repo
from app.schemas.admin.admin import FaqCreate, FaqUpdate

INSTITUTION_ID = uuid4()


def test_a_missing_faq_is_none_and_not_an_error() -> None:
    client = MagicMock()
    one = client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value
    one.execute.return_value = None
    assert repo.get_faq(client, "1") is None
    one.execute.return_value = MagicMock(data={"faq_id": "1"})
    assert repo.get_faq(client, "1") == {"faq_id": "1"}


def test_list_faqs_active_only_by_default() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value
    found = chain.eq.return_value.eq.return_value.eq.return_value
    ordered = found.order.return_value.order
    ordered.return_value.limit.return_value.execute.return_value.data = [{"faq_id": "1"}]

    rows = repo.list_faqs(client, INSTITUTION_ID, category="general")

    assert rows == [{"faq_id": "1"}]
    client.table.assert_called_once_with("faqs")
    chain.eq.assert_called_once_with("institution_id", str(INSTITUTION_ID))
    chain.eq.return_value.eq.assert_called_once_with("category", "general")
    chain.eq.return_value.eq.return_value.eq.assert_called_once_with("is_active", True)
    # The second key keeps an FAQ in its place when it changes: the first is the same for most.
    found.order.assert_called_once_with("display_order")
    ordered.assert_called_once_with("created_at")


def test_list_faqs_without_institution_returns_global_and_scoped() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value
    ordered = chain.eq.return_value.order.return_value.order.return_value
    ordered.limit.return_value.execute.return_value.data = []

    rows = repo.list_faqs(client)

    assert rows == []
    chain.eq.assert_called_once_with("is_active", True)


def test_create_faq_inserts_payload() -> None:
    client = MagicMock()
    client.table.return_value.insert.return_value.execute.return_value.data = [
        {"faq_id": "1"}
    ]

    row = repo.create_faq(
        client, FaqCreate(institution_id=INSTITUTION_ID, question="Q", answer="A")
    )

    assert row == {"faq_id": "1"}
    inserted = client.table.return_value.insert.call_args.args[0]
    assert inserted["institution_id"] == str(INSTITUTION_ID)
    assert inserted["question"] == "Q"
    assert inserted["is_active"] is True


def test_update_and_delete_faq() -> None:
    client = MagicMock()
    client.table.return_value.update.return_value.eq.return_value.execute.return_value.data = [
        {"faq_id": "1"}
    ]

    row = repo.update_faq(client, "1", FaqUpdate(answer="A2"))
    assert row == {"faq_id": "1"}
    saved = client.table.return_value.update.call_args.args[0]
    assert saved["answer"] == "A2"
    # The table does not record the time of a change itself.
    age = datetime.now(timezone.utc) - datetime.fromisoformat(saved.pop("updated_at"))
    assert timedelta(0) <= age < timedelta(minutes=1)
    assert saved == {"answer": "A2"}

    repo.delete_faq(client, "1")
    client.table.return_value.delete.assert_called_once()
    client.table.return_value.delete.return_value.eq.assert_called_once_with(
        "faq_id", "1"
    )


def test_list_faqs_can_include_the_inactive_ones() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value.eq.return_value
    ordered = chain.order.return_value.order.return_value
    ordered.limit.return_value.execute.return_value.data = [{"faq_id": "1"}]

    assert repo.list_faqs(client, INSTITUTION_ID, include_inactive=True) == [{"faq_id": "1"}]
    chain.eq.assert_not_called()


def test_update_faq_rejects_empty_payload() -> None:
    client = MagicMock()

    with pytest.raises(ValueError, match="empty"):
        repo.update_faq(client, "1", FaqUpdate())

    client.table.assert_not_called()


def test_only_an_unchanged_faq_is_marked_as_published() -> None:
    client = MagicMock()
    update = client.table.return_value.update
    matched = update.return_value.eq.return_value.eq.return_value.execute
    matched.return_value.data = [{"faq_id": "1", "is_published": True}]
    read = {"faq_id": "1", "updated_at": "2026-12-13T08:00:00.000001+00:00"}

    assert repo.mark_published(client, read) == {"faq_id": "1", "is_published": True}
    update.assert_called_once_with({"is_published": True})
    update.return_value.eq.assert_called_once_with("faq_id", "1")
    update.return_value.eq.return_value.eq.assert_called_once_with("updated_at", read["updated_at"])

    matched.return_value.data = []
    assert repo.mark_published(client, read) is None
