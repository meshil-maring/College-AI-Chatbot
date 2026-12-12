"""The admin reads and writes of the notices table."""

from unittest.mock import MagicMock
from uuid import uuid4

import pytest

from app.repositories.admin import admin_notices as repo
from app.schemas.admin.admin import NoticeCreate, NoticeUpdate

INSTITUTION_ID = uuid4()


def test_a_missing_notice_is_none_and_not_an_error() -> None:
    client = MagicMock()
    one = client.table.return_value.select.return_value.eq.return_value.maybe_single.return_value
    one.execute.return_value = None
    assert repo.get_notice(client, "1") is None
    one.execute.return_value = MagicMock(data={"notice_id": "1"})
    assert repo.get_notice(client, "1") == {"notice_id": "1"}


def test_list_notices_orders_pinned_first() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value
    chain.eq.return_value.eq.return_value.order.return_value.order.return_value.limit.return_value.execute.return_value.data = [
        {"notice_id": "1"}
    ]

    rows = repo.list_notices(client, INSTITUTION_ID)

    assert rows == [{"notice_id": "1"}]
    chain.eq.assert_called_once_with("institution_id", str(INSTITUTION_ID))
    chain.eq.return_value.eq.assert_called_once_with("is_active", True)
    chain.eq.return_value.eq.return_value.order.assert_called_once_with(
        "is_pinned", desc=True
    )
    chain.eq.return_value.eq.return_value.order.return_value.order.assert_called_once_with(
        "published_at", desc=True
    )


def test_list_notices_can_include_the_inactive_ones() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value.eq.return_value
    chain.order.return_value.order.return_value.limit.return_value.execute.return_value.data = [
        {"notice_id": "1"}
    ]

    assert repo.list_notices(client, INSTITUTION_ID, include_inactive=True) == [{"notice_id": "1"}]
    chain.eq.assert_not_called()


def test_create_notice_sets_created_by() -> None:
    client = MagicMock()
    client.table.return_value.insert.return_value.execute.return_value.data = [
        {"notice_id": "1"}
    ]
    created_by = uuid4()

    row = repo.create_notice(
        client, NoticeCreate(title="T", content="C"), created_by
    )

    assert row == {"notice_id": "1"}
    inserted = client.table.return_value.insert.call_args.args[0]
    assert inserted["created_by"] == str(created_by)
    assert inserted["title"] == "T"
    assert inserted["priority"] == "normal"


def test_create_notice_without_creator_leaves_created_by_absent() -> None:
    client = MagicMock()
    client.table.return_value.insert.return_value.execute.return_value.data = [
        {"notice_id": "1"}
    ]

    repo.create_notice(client, NoticeCreate(title="T", content="C"))

    inserted = client.table.return_value.insert.call_args.args[0]
    assert "created_by" not in inserted


def test_update_and_delete_notice() -> None:
    client = MagicMock()
    client.table.return_value.update.return_value.eq.return_value.execute.return_value.data = [
        {"notice_id": "1"}
    ]

    row = repo.update_notice(client, "1", NoticeUpdate(is_pinned=True))
    assert row == {"notice_id": "1"}
    client.table.return_value.update.assert_called_once_with({"is_pinned": True})

    repo.delete_notice(client, "1")
    client.table.return_value.delete.assert_called_once()
    client.table.return_value.delete.return_value.eq.assert_called_once_with(
        "notice_id", "1"
    )


def test_update_notice_rejects_empty_payload() -> None:
    client = MagicMock()

    with pytest.raises(ValueError, match="empty"):
        repo.update_notice(client, "1", NoticeUpdate())

    client.table.assert_not_called()
