"""Look for a published FAQ before a message is answered without college knowledge.

The intent rules read "Where is the canteen?" as general knowledge and "Is there
a gym?" as ambiguous, so those turns never search. An administrator who published
an FAQ with that very question expects its answer. The helpers here only find
candidates: each chat path authorizes them, and the model decides whether they
answer the question. When they do not, the turn continues as it would have.
"""

import logging
import re

from app.config import settings
from app.repositories.knowledge.public_knowledge import list_public_source_candidates
from app.schemas.ai.generation import RetrievedChunk
from app.schemas.knowledge.retrieval import RetrievalRequest
from app.services.ai.chat_support.intent_patterns import (
    _BARE_INSTITUTIONAL_TOPIC_PATTERN,
    _CASUAL_PATTERN,
)
from app.services.ai.chat_support.sources import _map_retrieval_result_to_chunk
from app.services.ai.conversation_intent import ConversationIntent
from app.services.knowledge.public_knowledge_policy import is_public_source

logger = logging.getLogger(__name__)

FAQ_SOURCE_TYPE = "faq"
MIN_QUESTION_WORDS = 2

_CHECKED_INTENTS = frozenset(
    {
        ConversationIntent.CASUAL,
        ConversationIntent.GENERAL_KNOWLEDGE,
        ConversationIntent.AMBIGUOUS,
    }
)

# "Hi there, ..." and "Thanks for the help. ..." in front of the real question.
_PLEASANTRY_PATTERN = re.compile(
    r"(?i)^[\s,.!?;:-]*(?:hi|hello|hey|there|everyone|sir|madam|ma['’]am|"
    r"good (?:morning|afternoon|evening)|"
    r"how are you(?: doing)?(?: today)?|you(?:['’]re| are) helpful|"
    r"(?:thanks|thank you)(?: so much| very much| a lot| again)*"
    r"(?: for\b[^.!?,;]*)?)(?![\w'’])[\s,.!?;:-]*"
)

# "How do I change my account password?" asks; "Change my account password" orders.
_QUESTION_WORD_PATTERN = re.compile(r"(?i)\b(?:how|where|who|what|when|which)\b")


def _without_pleasantries(message: str) -> str:
    previous = None
    while message != previous:
        previous = message
        message = _PLEASANTRY_PATTERN.sub("", message, count=1)
    return message.strip()


def faq_question(message: str, intent: ConversationIntent) -> str | None:
    """Return the question to compare with the FAQs, or None to leave the turn alone.

    Personal records and questions about the assistant itself are never compared,
    and a single topic such as "attendance?" keeps its clarifying reply.
    """
    if intent == ConversationIntent.RESTRICTED_ACTION:
        if not _QUESTION_WORD_PATTERN.search(message):
            return None
    elif intent not in _CHECKED_INTENTS:
        return None
    question = _without_pleasantries(message)
    if (
        len(question.split()) < MIN_QUESTION_WORDS
        or _CASUAL_PATTERN.search(question)
        or _BARE_INSTITUTIONAL_TOPIC_PATTERN.search(question)
    ):
        return None
    return question


def find_published_faqs(
    client, institution_id, question: str, *, search, actor_user_id=None
) -> list[RetrievedChunk]:
    """Return this college's published FAQs that are close to the question.

    ``search`` is the caller's retrieval function. With an actor it applies that
    person's audience, without one only anonymous access. A college without FAQs
    costs one small query and no embedding. This lookup is an extra step, so its
    failure is logged without content and the turn continues without FAQs.
    """
    try:
        results = [
            result
            for source in list_public_source_candidates(client, institution_id)
            if source.get("source_type") == FAQ_SOURCE_TYPE
            and is_public_source(source, institution_id)
            for result in search(
                RetrievalRequest(
                    query=question,
                    top_k=settings.retrieval_top_k,
                    institution_id=institution_id,
                    knowledge_source_id=source["knowledge_source_id"],
                    model_name=settings.embedding_model,
                    public_only=actor_user_id is None,
                    actor_user_id=actor_user_id,
                )
            ).results
        ]
    except Exception as failure:
        logger.warning(
            "event=published_faq_lookup_failed category=%s", type(failure).__name__
        )
        return []
    close = [
        result
        for result in results
        if result.similarity_score >= settings.faq_min_similarity
    ]
    close.sort(key=lambda result: result.similarity_score, reverse=True)
    return [
        _map_retrieval_result_to_chunk(result)
        for result in close[: settings.retrieval_top_k]
    ]
