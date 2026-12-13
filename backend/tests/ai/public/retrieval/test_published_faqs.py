"""Anonymous questions are answered from a published FAQ before anything else."""

import pytest

from app.config import settings
from app.core.errors import AppError
from app.services.ai.conversation_intent import ConversationIntent, direct_route_response

from .support import CHUNK_A, INST_A, KS_A, UUID, GenerationResult, _Client, _post

ANSWER = "The canteen is behind the library."
FAQ = f"Where is the canteen? {ANSWER}"
FOUND = GenerationResult(answer=f"{ANSWER} [Retrieved chunk {CHUNK_A}]")
NOT_FOUND = GenerationResult(answer=None, status="insufficient_context")
GENERAL = GenerationResult(answer="A general answer.")


class _Provider:
    """Gives the prepared answers one after the other."""

    def __init__(self, *answers):
        self.answers = list(answers)
        self.contexts = []

    def generate(self, context):
        self.contexts.append(context)
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer


def _college(*, source_type="faq"):
    """The shared hostile fixture, with college A's public source holding one FAQ."""
    client = _Client()
    chunk = client.tables["knowledge_chunks"][0]
    chunk["content_text"] = FAQ
    version = chunk["document_processing_runs"]["document_versions"]
    for source in (client.tables["knowledge_sources"][0], version["documents"]["knowledge_sources"]):
        source.update(source_type=source_type, title="Frequently Asked Questions")
    return client


@pytest.mark.parametrize(
    "question",
    [
        "Where is the canteen?",  # read as general knowledge
        "Is there a canteen?",  # read as ambiguous
        "Hi, where is the canteen?",  # read as small talk
        "How do I change my account password?",  # read as a request for a change
    ],
)
def test_a_published_faq_answers_and_names_its_source(question):
    client, provider = _college(), _Provider(FOUND)

    response, embed = _post(client, provider, question)

    assert response.status_code == 200
    assert response.json() == {
        "answer": ANSWER,
        "status": "success",
        "sources": [
            {"title": "Frequently Asked Questions", "section": "Programs", "quote": FAQ}
        ],
    }
    embed.assert_called_once()
    ((name, parameters),) = client.rpc_calls
    assert name == "search_public_knowledge_chunks"
    assert parameters["filter_institution_id"] == INST_A
    assert parameters["filter_knowledge_source_id"] == KS_A
    (context,) = provider.contexts
    assert context.public is True and context.user_question == question
    assert "anonymous public response" in context.grounding_instructions
    # The search result also names a private row and another college's row.
    assert [chunk.chunk_id for chunk in context.retrieved_knowledge] == [UUID(CHUNK_A)]
    assert "FORGED" not in str(context)
    assert "PRIVATE A" not in str(context) and "INSTITUTION B" not in str(context)


def test_a_faq_that_does_not_answer_leaves_the_general_answer():
    provider = _Provider(NOT_FOUND, GENERAL)

    response, _ = _post(_college(), provider, "What is photosynthesis?")

    assert response.json() == {"answer": "A general answer.", "status": "success", "sources": []}
    assert [bool(context.retrieved_knowledge) for context in provider.contexts] == [True, False]


@pytest.mark.parametrize(
    "question, intent",
    [
        ("Is there a canteen?", ConversationIntent.AMBIGUOUS),
        ("How do I change my account password?", ConversationIntent.RESTRICTED_ACTION),
    ],
)
def test_a_faq_that_does_not_answer_leaves_the_fixed_reply(question, intent):
    response, _ = _post(_college(), _Provider(NOT_FOUND), question)

    assert response.json() == {
        "answer": direct_route_response(intent),
        "status": "success",
        "sources": [],
    }


def test_a_distant_faq_is_not_given_to_the_model():
    client, provider = _college(), _Provider(GENERAL)
    for row in client.rpc_rows:
        row["distance"] = 1 - settings.faq_min_similarity + 0.01

    response, _ = _post(client, provider, "What is photosynthesis?")

    assert response.json()["answer"] == "A general answer."
    assert [context.retrieved_knowledge for context in provider.contexts] == [[]]


def test_a_college_without_faqs_answers_as_before_without_a_search():
    client, provider = _college(source_type="handbook"), _Provider(GENERAL)

    response, embed = _post(client, provider, "What is photosynthesis?")

    assert response.json()["answer"] == "A general answer."
    embed.assert_not_called()
    assert client.rpc_calls == []


def test_a_search_that_fails_does_not_stop_a_general_answer():
    client, provider = _college(), _Provider(GENERAL)
    client.rpc_error = RuntimeError("search is down")

    response, _ = _post(client, provider, "What is photosynthesis?")

    assert response.status_code == 200
    assert response.json()["answer"] == "A general answer."


def test_a_faq_that_is_no_longer_public_is_not_used():
    client, provider = _college(), _Provider(GENERAL)
    chunk = client.tables["knowledge_chunks"][0]
    chunk["document_processing_runs"]["document_versions"]["lifecycle_status"] = "archived"

    response, _ = _post(client, provider, "Where is the canteen?")

    assert response.json()["answer"] == "A general answer."
    assert [context.retrieved_knowledge for context in provider.contexts] == [[]]


def test_a_model_that_is_down_is_reported_as_for_a_college_question():
    provider = _Provider(AppError("down", 504, "AI_PROVIDER_TIMEOUT"))

    response, _ = _post(_college(), provider, "Where is the canteen?")

    assert response.status_code == 504
    assert response.json()["error"]["code"] == "PUBLIC_GENERATION_TIMEOUT"
    assert len(provider.contexts) == 1


@pytest.mark.parametrize(
    "message, status",
    [("Hello", 200), ("Who are you?", 200), ("Change my role.", 200), ("What is my timetable?", 401)],
)
def test_other_messages_do_not_search(message, status):
    client = _college()

    response, embed = _post(client, _Provider(GENERAL), message)

    assert response.status_code == status
    embed.assert_not_called()
    assert client.rpc_calls == []
