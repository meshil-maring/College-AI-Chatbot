"""The copy of an FAQ in the AI sources: replaced when it changes, and complete or absent."""

from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from app.core.errors import AppError
from app.services.knowledge import canonical_text as svc

MODULE = "app.services.knowledge.canonical_text"
INSTITUTION_ID, SOURCE_ID, DOCUMENT_ID = (str(uuid4()) for _ in range(3))
OLD_VERSION_ID, NEW_VERSION_ID, RUN_ID = (str(uuid4()) for _ in range(3))


@pytest.fixture
def copy():
    """A college with an FAQ source and no copy yet; storage and pipeline are stand-ins."""
    tables = {name: MagicMock() for name in ("knowledge_sources", "document_versions", "documents")}
    db = MagicMock()
    db.table.side_effect = tables.__getitem__
    steps: list[str] = []

    def step(name, result=None):
        return lambda *_args, **_kwargs: steps.append(name) or result

    with (
        patch(f"{MODULE}.get_r2_client"),
        patch(f"{MODULE}.delete_file") as delete_file,
        patch(f"{MODULE}.purge_version_retrieval_content", side_effect=step("purge")) as purge,
        patch(f"{MODULE}.upload_file", side_effect=step("upload")) as upload,
        patch(f"{MODULE}.create_document", side_effect=step("document", {"document_id": DOCUMENT_ID})) as document,
        patch(
            f"{MODULE}.create_next_document_version",
            side_effect=step("version", {"document_version_id": NEW_VERSION_ID}),
        ) as version,
        patch(f"{MODULE}.create_processing_run", side_effect=step("run", {"processing_run_id": RUN_ID})) as run,
        patch(f"{MODULE}.process_run_to_retrieval", side_effect=step("process", {"chunks_created": 2})) as process,
        patch(f"{MODULE}.update_document_version_lifecycle", side_effect=step("publish")) as publish,
    ):
        found = SimpleNamespace(
            db=db, tables=tables, steps=steps, delete_file=delete_file, purge=purge, upload=upload,
            document=document, version=version, run=run, process=process, publish=publish,
        )
        _sources(found, [{"knowledge_source_id": SOURCE_ID}])
        _found_by_marker(found, [])
        yield found


def _sources(copy, rows) -> None:
    """What the search for the college's FAQ source answers."""
    chain = copy.tables["knowledge_sources"].select.return_value.eq.return_value.eq.return_value
    chain.order.return_value.limit.return_value.execute.return_value.data = rows


def _found_by_marker(copy, rows) -> None:
    chain = copy.tables["document_versions"].select.return_value.eq.return_value
    chain.limit.return_value.execute.return_value.data = rows


def _sync(copy, institution_id=INSTITUTION_ID) -> dict:
    return svc.sync_canonical_text_record(
        institution_id=institution_id,
        source_type="faq",
        knowledge_source_title="Frequently Asked Questions",
        marker="faq:123",
        canonical_text="FAQ [general] Q\nA",
        actor_user_id="u1",
        client=copy.db,
    )


def test_the_first_copy_is_a_new_document_with_the_text(copy) -> None:
    result = _sync(copy)

    assert (result["document_id"], result["status"]) == (DOCUMENT_ID, "synced")
    # The upload can fail on its own, so nothing exists before it.
    assert copy.steps == ["upload", "document", "version", "run", "process", "publish"]
    assert copy.upload.call_args.args[3] == b"FAQ [general] Q\nA"
    # The marker in the version's label is how the copy is found again.
    payload = copy.version.call_args.args[1]
    assert (payload.version_label, payload.file_type) == ("faq:123", "txt")
    copy.document.assert_called_once_with(copy.db, SOURCE_ID)
    copy.process.assert_called_once_with(RUN_ID, copy.db)
    copy.publish.assert_called_once_with(copy.db, NEW_VERSION_ID, "published")


def test_the_next_copy_replaces_the_old_text(copy) -> None:
    _found_by_marker(copy, [{"document_id": DOCUMENT_ID}])
    # The row as the database answers it, read by the real repository.
    row = {"document_id": DOCUMENT_ID, "document_versions": [{"document_version_id": OLD_VERSION_ID}]}
    chain = copy.tables["documents"].select.return_value.eq.return_value.order.return_value
    chain.maybe_single.return_value.execute.return_value.data = row

    assert _sync(copy)["document_id"] == DOCUMENT_ID

    copy.purge.assert_called_once_with(copy.db, [OLD_VERSION_ID])
    assert copy.steps == ["purge", "upload", "version", "run", "process", "publish"]


def test_a_failed_upload_leaves_no_document_behind(copy) -> None:
    copy.upload.side_effect = ConnectionError("storage is down")
    with pytest.raises(ConnectionError):
        _sync(copy)
    assert copy.steps == []


@pytest.mark.parametrize("fault", [AppError("no", status_code=409, code="NO"), RuntimeError("database is down")])
def test_a_failed_registration_removes_the_uploaded_file(copy, fault) -> None:
    copy.version.side_effect = fault
    with pytest.raises(AppError) as error:
        _sync(copy)
    assert error.value.code == ("NO" if isinstance(fault, AppError) else "RAG_SYNC_FAILED")
    assert copy.delete_file.call_args.args[2] == copy.upload.call_args.args[2]
    copy.process.assert_not_called()


def test_a_college_with_two_sources_uses_the_oldest(copy) -> None:
    """Two first publications at the same moment can each create one."""
    _sources(copy, [{"knowledge_source_id": SOURCE_ID}])
    _sync(copy)
    chain = copy.tables["knowledge_sources"].select.return_value.eq.return_value.eq
    chain.assert_called_once_with("institution_id", INSTITUTION_ID)
    chain.return_value.order.assert_called_once_with("created_at")
    chain.return_value.order.return_value.limit.assert_called_once_with(1)
    copy.tables["knowledge_sources"].insert.assert_not_called()


def test_the_first_publication_creates_the_colleges_public_source(copy) -> None:
    _sources(copy, [])
    insert = copy.tables["knowledge_sources"].insert
    insert.return_value.execute.return_value.data = [{"knowledge_source_id": SOURCE_ID}]

    assert _sync(copy)["knowledge_source_id"] == SOURCE_ID

    row = insert.call_args.args[0]
    assert (row["institution_id"], row["source_type"], row["title"]) == (INSTITUTION_ID, "faq", "Frequently Asked Questions")
    assert (row["visibility"], row["lifecycle_status"]) == ("public", "published")


def test_a_global_text_has_a_source_without_a_college(copy) -> None:
    chain = copy.tables["knowledge_sources"].select.return_value.eq.return_value
    chain.is_.return_value.order.return_value.limit.return_value.execute.return_value.data = []
    insert = copy.tables["knowledge_sources"].insert
    insert.return_value.execute.return_value.data = [{"knowledge_source_id": SOURCE_ID}]

    _sync(copy, institution_id=None)

    chain.is_.assert_called_once_with("institution_id", "null")
    assert "institution_id" not in insert.call_args.args[0]


def test_removing_deletes_the_document_if_there_is_one(copy) -> None:
    with patch(f"{MODULE}.delete_document") as delete:
        assert svc.remove_canonical_text_record("faq:123", client=copy.db) is False
        delete.assert_not_called()

        _found_by_marker(copy, [{"document_id": DOCUMENT_ID}])
        assert svc.remove_canonical_text_record("faq:123", client=copy.db) is True
        delete.assert_called_once_with(DOCUMENT_ID, client=copy.db)
    copy.tables["document_versions"].select.return_value.eq.assert_called_with("version_label", "faq:123")
