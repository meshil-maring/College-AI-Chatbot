"""A signed-in question is answered from a published FAQ before anything else."""

from types import SimpleNamespace
from uuid import UUID

import pytest

from app.core.errors import AppError
from app.schemas.ai.generation import SourceReference
from app.schemas.knowledge.retrieval import RetrievalResponse, RetrievalResult
from app.services.ai import chat
from app.services.ai.chat_support import published_faqs
from app.services.ai.conversation_intent import ConversationIntent, direct_route_response
from app.services.ai.generation_provider import GenerationResult
from ..resource_scope.conftest import ACTOR, CHUNK, SOURCE, TENANT, flow  # noqa: F401

ANSWER = "The canteen is behind the library."
FOUND = GenerationResult(
    answer=ANSWER,
    source_references=[SourceReference(chunk_id=UUID(CHUNK), quote=ANSWER, similarity_score=0.8)],
    status="success",
)
NOT_FOUND = GenerationResult(answer=None, status="insufficient_context")
GENERAL = GenerationResult(answer="A general answer.", status="success")


@pytest.fixture
def ask(flow, monkeypatch):  # noqa: F811
    """Ask with one published FAQ; a policy names the sources of the chunks it was given."""
    flow.retrieve.return_value = RetrievalResponse(results=[
        RetrievalResult(chunk_id=CHUNK, text=f"Where is the canteen? {ANSWER}", similarity_score=0.8)])
    monkeypatch.setattr(published_faqs, "list_public_source_candidates", lambda *_: [{
        "knowledge_source_id": SOURCE, "institution_id": TENANT, "source_type": "faq",
        "visibility": "public", "lifecycle_status": "published"}])
    monkeypatch.setattr(chat, "snapshot", lambda _client, _user, tenant, chunks, _messages: {
        "institution_id": str(tenant), "sources": {SOURCE: 3} if chunks else {}, "versions": {}})

    def run(question, *answers, selected=None):
        flow.provider.generate.side_effect = list(answers)
        return flow.run(question, selected=selected)

    return SimpleNamespace(run=run, flow=flow, contexts=lambda: [
        call.args[0] for call in flow.provider.generate.call_args_list])


@pytest.mark.parametrize("question", [
    "Where is the canteen?",                  # read as general knowledge
    "Is there a canteen?",                    # read as ambiguous
    "Hi, where is the canteen?",              # read as small talk
    "How do I change my account password?",    # read as a request for a change
])
def test_a_published_faq_answers_with_its_source(ask, question):
    response = ask.run(question, FOUND)

    assert (response.status, response.answer) == ("success", ANSWER)
    assert [str(reference.chunk_id) for reference in response.source_references] == [CHUNK]
    (context,) = ask.contexts()
    assert context.user_question == question
    assert [str(chunk.chunk_id) for chunk in context.retrieved_knowledge] == [CHUNK]
    assert str(ask.flow.retrieve.call_args.args[0].actor_user_id) == ACTOR
    assert ask.flow.state.messages[-1].knowledge_policy["sources"] == {SOURCE: 3}


def test_a_faq_that_does_not_answer_leaves_the_general_answer_without_its_source(ask):
    response = ask.run("What is photosynthesis?", NOT_FOUND, GENERAL)

    assert response.answer == "A general answer."
    assert response.source_references == [] and response.sources == []
    first, second = ask.contexts()
    assert first.retrieved_knowledge and not second.retrieved_knowledge
    assert "No institutional retrieval" in second.grounding_instructions
    # Otherwise, taking the unused FAQ back would hide this part of the conversation.
    assert ask.flow.state.messages[-1].knowledge_policy["sources"] == {}
    assert ask.flow.current.call_args.args[2]["sources"] == {}


@pytest.mark.parametrize("question, intent", [
    ("Is there a canteen?", ConversationIntent.AMBIGUOUS),
    ("How do I change my account password?", ConversationIntent.RESTRICTED_ACTION),
])
def test_a_faq_that_does_not_answer_leaves_the_fixed_reply(ask, question, intent):
    response = ask.run(question, NOT_FOUND)

    assert response.answer == direct_route_response(intent)
    assert len(ask.contexts()) == 1


@pytest.mark.parametrize("question", ["Hello", "Who are you?", "What is my attendance?", "Change my role."])
def test_other_messages_do_not_search(ask, question):
    ask.run(question, GENERAL)

    ask.flow.retrieve.assert_not_called()


def test_a_college_question_is_searched_once_as_before(ask):
    response = ask.run("When does the library open?", NOT_FOUND)

    assert response.status == "insufficient_context"
    ask.flow.retrieve.assert_called_once()
    assert ask.flow.retrieve.call_args.args[0].knowledge_source_id is None


def test_a_chat_about_one_resource_stays_with_that_resource(ask):
    response = ask.run("What is photosynthesis?", NOT_FOUND, selected=SOURCE)

    assert response.status == "insufficient_context"
    ask.flow.retrieve.assert_called_once()


def test_a_selected_resource_is_not_left_for_a_faq_after_a_greeting(ask):
    ask.run("Hi, where is the canteen?", GENERAL, selected=SOURCE)

    ask.flow.retrieve.assert_not_called()


def test_a_faq_taken_back_meanwhile_stops_the_answer(ask):
    ask.flow.current.side_effect = AppError("Source access changed", 409, "RESOURCE_CHANGED")

    with pytest.raises(AppError) as failure:
        ask.run("Where is the canteen?", FOUND)

    assert failure.value.code == "RESOURCE_CHANGED"
    assert ask.flow.current.call_args.args[2]["sources"] == {SOURCE: 3}
