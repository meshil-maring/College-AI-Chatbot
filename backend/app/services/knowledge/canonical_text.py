"""Copies of database records in the AI sources.

An FAQ stays the source of truth. Its text is stored as a ``.txt`` document in the
dedicated knowledge source of its institution, through the existing document,
version and processing pipeline. The record's marker (``faq:<uuid>``) is kept in the
document version's ``version_label``, which is how the copy is found again. Notices
only use the removal, for copies made before they stopped being an AI source.
"""

import hashlib
from uuid import UUID, uuid4

from supabase import Client

from app.config import settings
from app.core.errors import AppError
from app.db.supabase import get_admin_client
from app.repositories.admin.admin_knowledge import (
    create_next_document_version,
    get_document_with_versions,
    update_document_version_lifecycle,
)
from app.repositories.knowledge.ingestion import create_document, create_processing_run
from app.schemas.admin.admin import DocumentVersionCreate
from app.services.admin.admin_documents import (
    delete_document,
    process_run_to_retrieval,
    purge_version_retrieval_content,
)
from app.services.knowledge.storage import delete_file, get_r2_client, upload_file


def _get_or_create_canonical_knowledge_source(
    client: Client,
    institution_id: UUID | str | None,
    source_type: str,
    title: str,
    actor_user_id: UUID | str,
) -> dict:
    """Return the dedicated knowledge source for a canonical-text category."""
    query = (
        client.table("knowledge_sources")
        .select("knowledge_source_id, institution_id, source_type, title")
        .eq("source_type", source_type)
    )
    if institution_id is not None:
        query = query.eq("institution_id", str(institution_id))
    else:
        query = query.is_("institution_id", "null")
    # Two first publications at the same moment can each create one; the oldest is used.
    existing = query.order("created_at").limit(1).execute().data
    if existing:
        return existing[0]

    row: dict = {
        "source_type": source_type,
        "title": title,
        "authority_level": "official",
        "lifecycle_status": "published",
        # FAQ synchronization is the existing deliberate public
        # publication workflow. Type alone is never used for authorization.
        "visibility": "public",
        "created_by_user_id": str(actor_user_id),
    }
    if institution_id is not None:
        row["institution_id"] = str(institution_id)
    created = client.table("knowledge_sources").insert(row).execute()
    return created.data[0]


def find_document_by_marker(client: Client, marker: str) -> str | None:
    """Return the document id tagged with the given version-label marker."""
    response = (
        client.table("document_versions")
        .select("document_id")
        .eq("version_label", marker)
        .limit(1)
        .execute()
    )
    if not response.data:
        return None
    return response.data[0]["document_id"]


def sync_canonical_text_record(
    institution_id: UUID | str | None,
    source_type: str,
    knowledge_source_title: str,
    marker: str,
    canonical_text: str,
    actor_user_id: UUID | str,
    client: Client | None = None,
) -> dict:
    """Store/sync a canonical-text record through the RAG pipeline.

    Creates (or supersedes) the synthetic document tagged with ``marker``,
    uploads the rendered text, and runs the existing pipeline so the current
    content is the only retrievable content for the record. Institution scope
    is preserved via the dedicated knowledge source.
    """
    db = client or get_admin_client()

    ks = _get_or_create_canonical_knowledge_source(
        db, institution_id, source_type, knowledge_source_title, actor_user_id
    )

    document_id = find_document_by_marker(db, marker)
    if document_id is not None:
        # Remove stale retrieval content of the previous synthetic versions.
        previous = get_document_with_versions(db, document_id)
        old_version_ids = [v["document_version_id"] for v in previous["versions"]]
        purge_version_retrieval_content(db, old_version_ids)

    data = canonical_text.encode("utf-8")
    checksum = f"sha256:{hashlib.sha256(data).hexdigest()}"
    scope = str(institution_id) if institution_id is not None else "global"
    object_key = f"{scope}/{ks['knowledge_source_id']}/{uuid4()}/{marker}.txt"

    # Uploaded before any row exists, so that a failure leaves no empty document.
    r2 = get_r2_client()
    upload_file(r2, settings.r2_bucket, object_key, data, "text/plain")

    try:
        if document_id is None:
            document_id = create_document(db, ks["knowledge_source_id"])["document_id"]
        version = create_next_document_version(
            db,
            DocumentVersionCreate(
                document_id=UUID(str(document_id)),
                original_filename=f"{marker}.txt",
                file_type="txt",
                mime_type="text/plain",
                file_size_bytes=len(data),
                storage_bucket=settings.r2_bucket,
                storage_object_key=object_key,
                file_checksum=checksum,
                version_label=marker,
            ),
            actor_user_id,
        )
        run = create_processing_run(
            db,
            document_version_id=version["document_version_id"],
            processor_name=settings.app_name,
            processor_version=settings.app_version,
        )
    except AppError:
        delete_file(r2, settings.r2_bucket, object_key)
        raise
    except Exception as exc:
        delete_file(r2, settings.r2_bucket, object_key)
        raise AppError(
            "Canonical-text version registration failed",
            status_code=500,
            code="RAG_SYNC_FAILED",
        ) from exc

    pipeline = process_run_to_retrieval(run["processing_run_id"], db)
    update_document_version_lifecycle(db, version["document_version_id"], "published")

    return {
        "knowledge_source_id": ks["knowledge_source_id"],
        "document_id": document_id,
        "document_version_id": version["document_version_id"],
        "processing_run_id": run["processing_run_id"],
        "chunks_created": pipeline["chunks_created"],
        "status": "synced",
    }


def remove_canonical_text_record(
    marker: str,
    client: Client | None = None,
) -> bool:
    """Remove the synthetic document for a marker (delete/archive path).

    The document, its versions, and all retrieval content are removed so no
    stale content remains retrievable. Returns True when a document existed.
    """
    db = client or get_admin_client()
    document_id = find_document_by_marker(db, marker)
    if document_id is None:
        return False
    delete_document(document_id, client=db)
    return True
