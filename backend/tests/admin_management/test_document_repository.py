"""The admin reads and writes of documents and their versions."""

from unittest.mock import MagicMock
from uuid import uuid4

from app.repositories.admin import admin_knowledge as repo
from app.schemas.admin.admin import DocumentVersionCreate

KS_ID = uuid4()
DOC_ID = uuid4()
LATEST_VERSION_ID = uuid4()


def test_list_documents_for_source_filters_by_knowledge_source() -> None:
    client = MagicMock()
    client.table.return_value.select.return_value.eq.return_value.order.return_value.execute.return_value.data = [
        {
            "document_id": str(DOC_ID),
            "document_versions": [
                {"document_version_id": "v1", "version_number": 1},
                {"document_version_id": "v2", "version_number": 2},
            ],
        }
    ]

    rows = repo.list_documents_for_source(client, KS_ID)

    assert len(rows) == 1
    # Frontend expects `versions` (newest first) for rendering.
    assert [v["version_number"] for v in rows[0]["versions"]] == [2, 1]
    client.table.assert_called_once_with("documents")
    client.table.return_value.select.return_value.eq.assert_called_once_with(
        "knowledge_source_id", str(KS_ID)
    )
    select_arg = client.table.return_value.select.call_args.args[0]
    assert "document_versions(*)" in select_arg


def test_get_document_with_versions_selects_nested_versions() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value.eq.return_value
    versions = [{"document_version_id": "v2"}, {"document_version_id": "v1"}]
    chain.order.return_value.maybe_single.return_value.execute.return_value.data = {
        "document_id": str(DOC_ID),
        "document_versions": versions,
    }

    row = repo.get_document_with_versions(client, DOC_ID)

    assert row["document_id"] == str(DOC_ID)
    # Under the same name as in the list: what replaces a document looks for it there.
    assert row["versions"] == versions
    client.table.assert_called_once_with("documents")
    select_arg = client.table.return_value.select.call_args.args[0]
    assert "document_versions(*)" in select_arg


def test_a_missing_document_is_none_and_not_an_error() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value.eq.return_value
    chain.order.return_value.maybe_single.return_value.execute.return_value = None
    assert repo.get_document_with_versions(client, DOC_ID) is None


def test_create_next_document_version_first_version_has_no_predecessor() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value.eq.return_value
    chain.order.return_value.limit.return_value.maybe_single.return_value.execute.return_value.data = None
    client.table.return_value.insert.return_value.execute.return_value.data = [
        {"version_number": 1}
    ]

    payload = DocumentVersionCreate(
        document_id=DOC_ID,
        original_filename="handbook.pdf",
        file_type="pdf",
        storage_bucket="college-documents",
        storage_object_key="documents/handbook.pdf",
    )
    created_by = uuid4()

    created = repo.create_next_document_version(client, payload, created_by)

    assert created == {"version_number": 1}
    row = client.table.return_value.insert.call_args.args[0]
    assert row["version_number"] == 1
    assert row["document_id"] == str(DOC_ID)
    assert row["lifecycle_status"] == "draft"
    assert row["storage_provider"] == "r2"
    assert row["created_by_user_id"] == str(created_by)
    assert "supersedes_version_id" not in row
    # No previous version -> nothing to supersede.
    client.table.return_value.update.assert_not_called()


def test_create_next_document_version_increments_and_supersedes() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value.eq.return_value
    chain.order.return_value.limit.return_value.maybe_single.return_value.execute.return_value.data = {
        "document_version_id": str(LATEST_VERSION_ID),
        "version_number": 3,
        "lifecycle_status": "published",
    }
    client.table.return_value.insert.return_value.execute.return_value.data = [
        {"version_number": 4}
    ]

    payload = DocumentVersionCreate(
        document_id=DOC_ID,
        original_filename="handbook-v2.pdf",
        file_type="pdf",
        storage_bucket="college-documents",
        storage_object_key="documents/handbook-v2.pdf",
        version_label="Revision B",
    )
    created_by = uuid4()

    created = repo.create_next_document_version(client, payload, created_by)

    assert created == {"version_number": 4}
    row = client.table.return_value.insert.call_args.args[0]
    assert row["version_number"] == 4
    assert row["supersedes_version_id"] == str(LATEST_VERSION_ID)
    assert row["version_label"] == "Revision B"
    # Previous latest version is moved to superseded.
    client.table.return_value.update.assert_called_once_with(
        {"lifecycle_status": "superseded"}
    )
    client.table.return_value.update.return_value.eq.assert_called_once_with(
        "document_version_id", str(LATEST_VERSION_ID)
    )


def test_create_next_document_version_does_not_resupersede() -> None:
    client = MagicMock()
    chain = client.table.return_value.select.return_value.eq.return_value
    chain.order.return_value.limit.return_value.maybe_single.return_value.execute.return_value.data = {
        "document_version_id": str(LATEST_VERSION_ID),
        "version_number": 2,
        "lifecycle_status": "superseded",
    }
    client.table.return_value.insert.return_value.execute.return_value.data = [
        {"version_number": 3}
    ]

    payload = DocumentVersionCreate(
        document_id=DOC_ID,
        original_filename="handbook-v3.pdf",
        file_type="pdf",
        storage_bucket="college-documents",
        storage_object_key="documents/handbook-v3.pdf",
    )

    repo.create_next_document_version(client, payload, uuid4())

    client.table.return_value.update.assert_not_called()


def test_update_document_version_lifecycle_updates_status() -> None:
    client = MagicMock()
    version_id = uuid4()

    repo.update_document_version_lifecycle(client, version_id, "approved")

    client.table.assert_called_once_with("document_versions")
    client.table.return_value.update.assert_called_once_with(
        {"lifecycle_status": "approved"}
    )
    client.table.return_value.update.return_value.eq.assert_called_once_with(
        "document_version_id", str(version_id)
    )
