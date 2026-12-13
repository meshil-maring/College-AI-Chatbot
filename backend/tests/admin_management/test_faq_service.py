"""Phase Admin-3 tests — FAQ RAG synchronization service.

The database record is the source of truth; canonical text is rendered from
it and synced through the document/version/processing pipeline. Deletes and
deactivations remove retrievable content.
"""

from unittest.mock import MagicMock, patch
from uuid import uuid4

import pytest

from app.core.errors import AppError
from app.services.admin import admin_faq
from app.schemas.admin.admin import FaqCreate, FaqUpdate

FAQ_ID = str(uuid4())
ACTOR = "70000000-0000-0000-0000-000000000001"
INSTITUTION_ID = "30000000-0000-0000-0000-000000000001"


def _faq(**overrides) -> dict:
    row = {
        "faq_id": FAQ_ID,
        "institution_id": INSTITUTION_ID,
        "category": "general",
        "question": "What are the library hours?",
        "answer": "8am to 10pm on weekdays.",
        "display_order": 0,
        "is_active": True,
        "is_published": True,
    }
    row.update(overrides)
    return row


def test_faq_canonical_text_renders_category_question_answer() -> None:
    text = admin_faq.render_faq_canonical_text(_faq())
    assert text == "FAQ [general] What are the library hours?\n8am to 10pm on weekdays."


def test_faq_marker_includes_type_prefix() -> None:
    assert admin_faq.faq_marker(FAQ_ID) == f"faq:{FAQ_ID}"


def test_create_faq_stays_out_of_rag_until_published() -> None:
    db = MagicMock()
    faq = _faq(is_published=False)
    with (
        patch("app.services.admin.admin_faq.get_admin_client", return_value=db),
        patch("app.repositories.admin.admin_faqs.create_faq", return_value=faq),
        patch("app.services.admin.admin_faq.sync_canonical_text_record") as sync_mock,
    ):
        result = admin_faq.create_faq(
            FaqCreate(institution_id=uuid4(), question="Q?", answer="A"), ACTOR
        )

    assert result == faq
    sync_mock.assert_not_called()


def test_publish_faq_wraps_sync_failure() -> None:
    db = MagicMock()
    with (
        patch("app.services.admin.admin_faq.get_admin_client", return_value=db),
        patch("app.repositories.admin.admin_faqs.get_faq", return_value=_faq()),
        patch("app.repositories.admin.admin_faqs.update_faq", return_value=_faq()),
        patch("app.services.admin.admin_faq.remove_canonical_text_record"),
        patch(
            "app.services.admin.admin_faq.sync_canonical_text_record",
            side_effect=RuntimeError("pipeline down"),
        ),
    ):
        with pytest.raises(AppError) as exc:
            admin_faq.publish_faq(FAQ_ID, ACTOR)
    assert exc.value.code == "RAG_SYNC_FAILED"


def test_update_faq_reactivates_with_resync() -> None:
    db = MagicMock()
    updated = _faq(answer="Updated answer")
    with (
        patch("app.services.admin.admin_faq.get_admin_client", return_value=db),
        patch("app.repositories.admin.admin_faqs.get_faq", return_value=_faq()),
        patch("app.repositories.admin.admin_faqs.update_faq", return_value=updated),
        patch("app.repositories.admin.admin_faqs.mark_published", return_value=updated),
        patch("app.services.admin.admin_faq.remove_canonical_text_record"),
        patch("app.services.admin.admin_faq.sync_canonical_text_record") as sync_mock,
    ):
        result = admin_faq.update_faq(FAQ_ID, FaqUpdate(answer="Updated answer"), ACTOR)

    assert result == updated
    sync_mock.assert_called_once()
    assert updated["answer"] in sync_mock.call_args.kwargs["canonical_text"]


def test_update_faq_deactivation_removes_retrievable_content() -> None:
    db = MagicMock()
    with (
        patch("app.services.admin.admin_faq.get_admin_client", return_value=db),
        patch("app.repositories.admin.admin_faqs.get_faq", return_value=_faq()),
        patch(
            "app.repositories.admin.admin_faqs.update_faq",
            return_value=_faq(is_active=False),
        ),
        patch(
            "app.services.admin.admin_faq.remove_canonical_text_record", return_value=True
        ) as remove_mock,
        patch("app.services.admin.admin_faq.sync_canonical_text_record") as sync_mock,
    ):
        admin_faq.update_faq(FAQ_ID, FaqUpdate(is_active=False), ACTOR)

    remove_mock.assert_called_once_with(f"faq:{FAQ_ID}", client=db)
    sync_mock.assert_not_called()


def test_update_faq_404_when_missing() -> None:
    db = MagicMock()
    with (
        patch("app.services.admin.admin_faq.get_admin_client", return_value=db),
        patch("app.repositories.admin.admin_faqs.get_faq", return_value=None),
    ):
        with pytest.raises(AppError) as exc:
            admin_faq.update_faq(FAQ_ID, FaqUpdate(answer="x"), ACTOR)
    assert exc.value.status_code == 404


def test_delete_faq_removes_record_and_rag_content() -> None:
    db = MagicMock()
    with (
        patch("app.services.admin.admin_faq.get_admin_client", return_value=db),
        patch("app.repositories.admin.admin_faqs.get_faq", return_value=_faq()),
        patch("app.repositories.admin.admin_faqs.delete_faq") as delete_mock,
        patch(
            "app.services.admin.admin_faq.remove_canonical_text_record", return_value=True
        ) as remove_mock,
    ):
        result = admin_faq.delete_faq(FAQ_ID)

    assert result["faq_id"] == FAQ_ID
    delete_mock.assert_called_once_with(db, FAQ_ID)
    remove_mock.assert_called_once_with(f"faq:{FAQ_ID}", client=db)


def test_delete_faq_404_when_missing() -> None:
    db = MagicMock()
    with (
        patch("app.services.admin.admin_faq.get_admin_client", return_value=db),
        patch("app.repositories.admin.admin_faqs.get_faq", return_value=None),
    ):
        with pytest.raises(AppError) as exc:
            admin_faq.delete_faq(FAQ_ID)
    assert exc.value.status_code == 404
