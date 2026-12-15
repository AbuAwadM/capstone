"""Conversation memory backed by OmniShop PostgreSQL."""

from .data_access import (
    fetch_conversation_history,
    fetch_conversation_state,
)


MAX_HISTORY_MESSAGES = 10


def get_conversation_memory(
    conversation_id: int,
    customer_id: int,
    current_message_id: int | None = None,
) -> list[dict]:
    """Return recent authorized messages in chronological order."""

    return fetch_conversation_history(
        conversation_id=conversation_id,
        customer_id=customer_id,
        before_message_id=current_message_id,
        limit=MAX_HISTORY_MESSAGES,
    )


def get_conversation_context(
    conversation_id: int,
    customer_id: int,
    current_message_id: int | None = None,
) -> dict:
    """Return the current conversation state and memory."""

    state = fetch_conversation_state(
        conversation_id=conversation_id,
        customer_id=customer_id,
    )

    if state is None:
        raise PermissionError("Conversation not available.")

    if state["status"] == "closed" or state["ai_paused"]:
        return {
            "state": state,
            "history": [],
            "can_respond": False,
        }

    history = get_conversation_memory(
        conversation_id=conversation_id,
        customer_id=customer_id,
        current_message_id=current_message_id,
    )

    return {
        "state": state,
        "history": history,
        "can_respond": True,
    }
