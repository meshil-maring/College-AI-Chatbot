"""Publishing gives an FAQ to the AI Assistant; drafts and old answers are never given."""

import itertools
from types import SimpleNamespace
from uuid import uuid4

from .support import (
    FAQ_ID,
    INSTITUTION_ID,
    MagicMock,
    _audit_db,
    _audit_rows,
    _faq_row,
    admin_auth,
    client,
    patch,
    pytest,
)

SERVICE = "app.services.admin.admin_faq"
URL = f"/api/v1/admin/faqs/{FAQ_ID}"
MARKER = f"faq:{FAQ_ID}"
DRAFT = _faq_row() | {"is_published": False, "updated_at": "when it was created"}
ANSWER, NEW_ANSWER = DRAFT["answer"], "9am to 5pm on weekdays."
TEXT = f"FAQ [general] {DRAFT['question']}\n"


@pytest.fixture
def faq():
    """The stored FAQ and the copies the assistant has, each kept by a stand-in."""
    rows, copies, steps, numbers = {FAQ_ID: dict(DRAFT)}, {}, [], itertools.count()

    def update(_client, faq_id, payload):
        steps.append("save")
        if str(faq_id) not in rows:
            return None
        changes = payload.model_dump(mode="json", exclude_unset=True)
        rows[str(faq_id)] |= changes | {"updated_at": f"change {next(numbers)}"}
        return dict(rows[str(faq_id)])

    def mark(_client, seen):
        steps.append("mark")
        row = rows.get(seen["faq_id"])
        if row is None or row["updated_at"] != seen["updated_at"]:
            return None
        row["is_published"] = True
        return dict(row)

    def copy(**record):
        steps.append("copy")
        document_id = f"{record['marker']} copy {next(numbers)}"
        copies[document_id] = record["canonical_text"]
        return {"document_id": document_id}

    def take(marker, client):
        steps.append("take")
        found = next((each for each in copies if each.startswith(marker)), None)
        return copies.pop(found, None) is not None

    def delete(_client, faq_id):
        steps.append("delete")
        rows.pop(str(faq_id))

    audit = _audit_db()
    with (
        patch(f"{SERVICE}.get_admin_client", return_value=MagicMock()),
        patch(f"{SERVICE}.faq_repo") as repo,
        patch(f"{SERVICE}.sync_canonical_text_record", side_effect=copy) as sync,
        patch(f"{SERVICE}.remove_canonical_text_record", side_effect=take) as remove,
        patch(f"{SERVICE}.delete_document", side_effect=lambda found, client: copies.pop(found)),
        patch("app.api.admin.common.get_admin_client", return_value=audit),
    ):
        repo.get_faq.side_effect = lambda _client, faq_id: rows.get(str(faq_id)) and dict(rows[str(faq_id)])
        repo.update_faq.side_effect = update
        repo.mark_published.side_effect = mark
        repo.delete_faq.side_effect = delete
        yield SimpleNamespace(
            rows=rows,
            known=lambda: list(copies.values()),
            steps=steps,
            repo=repo,
            sync=sync,
            copy=copy,
            remove=remove,
            audit=audit,
        )


def _published(faq) -> None:
    faq.rows[FAQ_ID] = DRAFT | {"is_published": True}
    faq.copy(marker=MARKER, canonical_text=TEXT + ANSWER)
    faq.steps.clear()


def _error(response) -> tuple:
    return response.status_code, response.json()["error"]["code"]


def _shown(faq) -> tuple:
    return faq.rows[FAQ_ID]["is_active"], faq.rows[FAQ_ID]["is_published"]


@pytest.mark.parametrize("switched_off", [False, True], ids=["a draft", "one the old button switched off"])
def test_publishing_gives_the_text_to_the_assistant(faq, switched_off) -> None:
    faq.rows[FAQ_ID]["is_active"] = not switched_off

    response = client.patch(URL, json={"is_published": True})

    assert response.status_code == 200, response.text
    assert (response.json()["is_active"], response.json()["is_published"]) == (True, True)
    assert (_shown(faq), faq.known()) == ((True, True), [TEXT + ANSWER])
    copied = faq.sync.call_args.kwargs
    assert (copied["institution_id"], copied["source_type"]) == (INSTITUTION_ID, "faq")
    entry = [row for row in _audit_rows(faq.audit) if "action" in row][0]
    assert (entry["action"], entry["record_data"]) == ("faq.update", {"is_published": True})


def test_the_older_publish_address_does_the_same(faq) -> None:
    assert client.post(f"{URL}/publish").status_code == 200
    assert (_shown(faq), faq.known()) == ((True, True), [TEXT + ANSWER])


def test_editing_a_published_faq_replaces_the_answer(faq) -> None:
    _published(faq)
    response = client.patch(URL, json={"answer": NEW_ANSWER})
    assert (response.status_code, response.json()["is_published"]) == (200, True)
    assert (_shown(faq), faq.known()) == ((True, True), [TEXT + NEW_ANSWER])
    # The old answer goes first; "published" comes last.
    assert faq.steps == ["take", "save", "copy", "mark"]


def test_editing_a_draft_gives_nothing_to_the_assistant(faq) -> None:
    assert client.patch(URL, json={"answer": NEW_ANSWER}).status_code == 200
    assert faq.rows[FAQ_ID]["answer"] == NEW_ANSWER
    assert (_shown(faq), faq.known()) == ((True, False), [])


@pytest.mark.parametrize("change", [{"is_published": False}, {"is_active": False}])
def test_taking_an_faq_back_removes_its_text_first(faq, change) -> None:
    _published(faq)
    assert client.patch(URL, json=change).status_code == 200
    assert faq.known() == []
    assert False in _shown(faq)
    assert faq.steps == ["take", "save"]


def test_deleting_an_faq_removes_its_text_first(faq) -> None:
    _published(faq)
    response = client.delete(URL)
    assert (response.status_code, response.json()["faq"]["faq_id"]) == (200, FAQ_ID)
    assert (faq.rows, faq.known(), faq.steps) == ({}, [], ["take", "delete"])


@pytest.mark.parametrize("change", [{"is_published": True}, {"answer": NEW_ANSWER}])
def test_a_failed_copy_leaves_a_draft_and_says_so(faq, change) -> None:
    _published(faq)
    faq.sync.side_effect = ConnectionError("embedding service is down")

    response = client.patch(URL, json=change)

    assert _error(response) == (502, "RAG_SYNC_FAILED")
    assert "saved as a draft" in response.json()["error"]["message"]
    assert "embedding" not in response.text
    assert (_shown(faq), faq.known()) == ((True, False), [])
    assert faq.rows[FAQ_ID]["answer"] == change.get("answer", ANSWER)


@pytest.mark.parametrize("change", [{"answer": NEW_ANSWER}, {"is_published": False}, None], ids=["edit", "unpublish", "delete"])
def test_a_change_during_the_copy_wins(faq, change) -> None:
    """Another administrator is faster than the copy, which is then out of date."""

    def slow_copy(**record):
        done = faq.copy(**record)
        if change is None:
            faq.rows.clear()
        else:
            faq.rows[FAQ_ID] |= change | {"updated_at": "meanwhile"}
        return done

    faq.sync.side_effect = slow_copy
    response = client.patch(URL, json={"is_published": True})

    assert _error(response) == (409, "FAQ_CHANGED")
    assert faq.known() == []
    assert faq.rows == ({} if change is None else {FAQ_ID: DRAFT | change | {"updated_at": "meanwhile"}})
    assert _audit_rows(faq.audit) == []


def test_two_publications_at_once_leave_the_newest_answer(faq) -> None:
    """The slower one removes its own copy, not the copy of the other."""

    def slow_copy(**record):
        faq.sync.side_effect = faq.copy
        client.patch(URL, json={"answer": NEW_ANSWER, "is_published": True})
        return faq.copy(**record)

    faq.sync.side_effect = slow_copy
    assert _error(client.patch(URL, json={"is_published": True})) == (409, "FAQ_CHANGED")
    assert (_shown(faq), faq.known()) == ((True, True), [TEXT + NEW_ANSWER])


@pytest.mark.parametrize("method", ["PATCH", "DELETE"])
def test_nothing_changes_when_the_old_answer_cannot_be_removed(faq, method) -> None:
    _published(faq)
    faq.remove.side_effect = ConnectionError("database is down")
    response = client.request(method, URL, json={"is_published": False} if method == "PATCH" else None)
    assert response.status_code == 500
    assert (_shown(faq), faq.known(), faq.steps) == ((True, True), [TEXT + ANSWER], [])


@pytest.mark.parametrize("include_inactive", [True, False])
def test_the_list_holds_switched_off_faqs_when_asked(faq, include_inactive) -> None:
    faq.repo.list_faqs.return_value = [DRAFT | {"is_active": False}]
    params = {"include_inactive": "true"} if include_inactive else None
    response = client.get("/api/v1/admin/faqs", params=params)
    assert [row["faq_id"] for row in response.json()] == [FAQ_ID]
    asked = faq.repo.list_faqs.call_args.kwargs
    assert (str(asked["institution_id"]), asked["include_inactive"]) == (INSTITUTION_ID, include_inactive)


REQUESTS = [("GET", URL, None), ("PATCH", URL, {"is_published": True}), ("POST", f"{URL}/publish", None), ("DELETE", URL, None)]


@pytest.mark.parametrize("institution_id", [str(uuid4()), None], ids=["another", "no"])
@pytest.mark.parametrize(("method", "url", "body"), REQUESTS)
def test_an_faq_of_another_or_no_institution_is_refused(faq, method, url, body, institution_id) -> None:
    faq.rows[FAQ_ID]["institution_id"] = institution_id
    assert _error(client.request(method, url, json=body)) == (403, "TENANT_MISMATCH")
    assert (faq.rows[FAQ_ID]["is_published"], faq.known(), faq.steps) == (False, [], [])
    assert _audit_rows(faq.audit) == []


@pytest.mark.parametrize(("method", "url", "body"), REQUESTS)
def test_an_faq_someone_else_deleted_is_not_found(faq, method, url, body) -> None:
    faq.rows.clear()
    assert _error(client.request(method, url, json=body)) == (404, "FAQ_NOT_FOUND")
    assert (faq.known(), faq.steps, _audit_rows(faq.audit)) == ([], [], [])


@pytest.mark.parametrize("is_published", [True, False])
def test_an_faq_deleted_just_before_it_is_saved_is_not_found(faq, is_published) -> None:
    faq.remove.side_effect = lambda marker, client: faq.rows.clear()
    assert _error(client.patch(URL, json={"is_published": is_published})) == (404, "FAQ_NOT_FOUND")
    assert (faq.known(), faq.steps, _audit_rows(faq.audit)) == ([], ["save"], [])
