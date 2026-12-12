"""Publishing shows a notice to students and Faculty, and never to the AI Assistant."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import uuid4

from app.schemas.admin.admin import NoticeUpdate
from app.services.admin import admin_notices
from .support import (
    INSTITUTION_ID,
    MagicMock,
    NOTICE_ID,
    _audit_db,
    _audit_rows,
    admin_auth,
    client,
    patch,
    pytest,
)

SERVICE = "app.services.admin.admin_notices"
URL = f"/api/v1/admin/notices/{NOTICE_ID}"
EARLIER = "2026-11-02T08:00:00+00:00"


def _notice(**changes) -> dict:
    return {
        "notice_id": NOTICE_ID,
        "institution_id": INSTITUTION_ID,
        "title": "Exam schedule",
        "content": "Midterms start Monday.",
        "category": "exam",
        "priority": "high",
        "is_active": True,
        "is_published": False,
        "is_pinned": False,
        "published_at": None,
    } | changes


@pytest.fixture
def table():
    """The stored notice, kept by a stand-in for the repository."""
    rows = {NOTICE_ID: _notice()}

    def update(_client, notice_id, payload):
        rows[str(notice_id)] |= payload.model_dump(mode="json", exclude_unset=True)
        return rows[str(notice_id)]

    audit = _audit_db()
    with (
        patch(f"{SERVICE}.get_admin_client", return_value=MagicMock()),
        patch(f"{SERVICE}.notice_repo") as repo,
        patch(f"{SERVICE}.remove_canonical_text_record") as remove_copy,
        patch("app.api.admin.common.get_admin_client", return_value=audit),
    ):
        repo.get_notice.side_effect = lambda _client, notice_id: rows.get(str(notice_id))
        repo.update_notice.side_effect = update
        repo.delete_notice.side_effect = lambda _client, notice_id: rows.pop(str(notice_id))
        yield SimpleNamespace(rows=rows, repo=repo, remove_copy=remove_copy, audit=audit)


def _store(table, **changes) -> None:
    table.rows[NOTICE_ID] = _notice(**changes)


def test_publishing_shows_a_draft_and_dates_it(table) -> None:
    response = client.patch(URL, json={"is_published": True})

    assert response.status_code == 200, response.text
    saved = table.rows[NOTICE_ID]
    assert (saved["is_active"], saved["is_published"]) == (True, True)
    age = datetime.now(timezone.utc) - datetime.fromisoformat(saved["published_at"])
    assert timedelta(0) <= age < timedelta(minutes=1)
    assert (response.json()["is_published"], response.json()["published_at"]) == (True, saved["published_at"])
    entry = [row for row in _audit_rows(table.audit) if "action" in row][0]
    assert (entry["action"], entry["record_data"]) == ("notice.update", {"is_published": True})


def test_publishing_again_keeps_the_first_date(table) -> None:
    _store(table, is_published=True, published_at=EARLIER)
    assert client.patch(URL, json={"is_published": True}).status_code == 200
    assert table.rows[NOTICE_ID]["published_at"] == EARLIER


def test_a_notice_the_old_button_switched_off_can_be_published(table) -> None:
    """It used to clear is_active, which also hid the notice from readers."""
    _store(table, is_active=False, is_published=True, published_at=EARLIER)
    assert client.patch(URL, json={"is_published": True}).status_code == 200
    saved = table.rows[NOTICE_ID]
    assert saved["is_active"] is True
    assert saved["published_at"] > EARLIER


def test_unpublishing_makes_it_a_draft_without_a_date(table) -> None:
    _store(table, is_published=True, published_at=EARLIER)
    assert client.patch(URL, json={"is_published": False}).status_code == 200
    saved = table.rows[NOTICE_ID]
    # Still active, so administrators keep it in their list.
    assert (saved["is_active"], saved["is_published"], saved["published_at"]) == (True, False, None)


@pytest.mark.parametrize("published", [True, False])
def test_editing_changes_neither_the_date_nor_who_sees_it(table, published) -> None:
    date = EARLIER if published else None
    _store(table, is_published=published, published_at=date)
    assert client.patch(URL, json={"content": "Midterms start Tuesday."}).status_code == 200
    saved = table.rows[NOTICE_ID]
    assert saved["content"] == "Midterms start Tuesday."
    assert (saved["is_published"], saved["published_at"]) == (published, date)


@pytest.mark.parametrize("change", [{"is_published": True}, {"is_published": False}, {"title": "New"}])
def test_every_change_removes_an_old_ai_copy(table, change) -> None:
    assert client.patch(URL, json=change).status_code == 200
    table.remove_copy.assert_called_once()
    assert table.remove_copy.call_args.args == (f"notice:{NOTICE_ID}",)


def test_deleting_removes_the_notice_and_an_old_ai_copy(table) -> None:
    response = client.delete(URL)
    assert response.status_code == 200
    assert response.json()["notice"]["notice_id"] == NOTICE_ID
    assert table.rows == {}
    assert table.remove_copy.call_args.args == (f"notice:{NOTICE_ID}",)


@pytest.mark.parametrize("include_inactive", [True, False])
def test_the_list_holds_switched_off_notices_when_asked(table, include_inactive) -> None:
    table.repo.list_notices.return_value = [_notice(is_active=False)]
    params = {"include_inactive": "true"} if include_inactive else None
    response = client.get("/api/v1/admin/notices", params=params)
    assert response.status_code == 200
    assert [row["notice_id"] for row in response.json()] == [NOTICE_ID]
    asked = table.repo.list_notices.call_args.kwargs
    assert str(asked["institution_id"]) == INSTITUTION_ID
    assert asked["include_inactive"] is include_inactive


@pytest.mark.parametrize("institution_id", [str(uuid4()), None], ids=["another", "no"])
@pytest.mark.parametrize("method", ["GET", "PATCH", "DELETE"])
def test_a_notice_of_another_or_no_institution_is_refused(table, method, institution_id) -> None:
    _store(table, institution_id=institution_id)
    before = dict(table.rows[NOTICE_ID])
    response = client.request(method, URL, json={"is_published": True} if method == "PATCH" else None)
    assert (response.status_code, response.json()["error"]["code"]) == (403, "TENANT_MISMATCH")
    assert table.rows == {NOTICE_ID: before}
    table.remove_copy.assert_not_called()
    assert _audit_rows(table.audit) == []


@pytest.mark.parametrize("method", ["GET", "PATCH", "DELETE"])
def test_a_notice_someone_else_deleted_is_not_found(table, method) -> None:
    table.rows.clear()
    response = client.request(method, URL, json={"is_published": True} if method == "PATCH" else None)
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOTICE_NOT_FOUND"
    table.repo.update_notice.assert_not_called()
    table.repo.delete_notice.assert_not_called()
    assert _audit_rows(table.audit) == []


def test_a_notice_deleted_while_it_is_published_is_not_found(table) -> None:
    table.repo.update_notice.side_effect = None
    table.repo.update_notice.return_value = None
    response = client.patch(URL, json={"is_published": True})
    assert (response.status_code, response.json()["error"]["code"]) == (404, "NOTICE_NOT_FOUND")
    assert _audit_rows(table.audit) == []


def test_publishing_writes_nothing_to_the_ai_sources() -> None:
    """The real repository and the real clean-up, on a database that records its use."""
    db = MagicMock()
    select = db.table.return_value.select.return_value.eq.return_value
    select.maybe_single.return_value.execute.return_value.data = _notice()
    select.limit.return_value.execute.return_value.data = []  # no old copy
    update = db.table.return_value.update
    update.return_value.eq.return_value.execute.return_value.data = [_notice(is_published=True)]
    with (
        patch(f"{SERVICE}.get_admin_client", return_value=db),
        patch("app.services.admin.admin_documents.get_r2_client") as storage,
    ):
        admin_notices.update_notice(NOTICE_ID, NoticeUpdate(is_published=True))

    assert {call.args[0] for call in db.table.call_args_list} == {"notices", "document_versions"}
    assert set(update.call_args.args[0]) == {"is_published", "is_active", "published_at"}
    db.table.return_value.insert.assert_not_called()
    storage.assert_not_called()
