"""Message events: the place other features react to messages, whatever the channel.

    events.subscribe("message_received", handler)   # a customer wrote in
    events.subscribe("message_sent", handler)       # a reply reached the platform

Handlers get the message's ID and run after the HTTP response has been sent
(as a FastAPI background task), so they open their own database session with
db.database.SessionLocal. A failing handler is logged and doesn't affect the
others.

This is where the AI agent plugs in: on "message_received" it checks the
conversation (ai_paused, ai_mode, which AI agent covers the platform), then
stores a draft for Review First or calls service.send_reply(sender="ai") for
Auto-Send. It never needs to know which platform the message came from.
"""

import logging
from collections.abc import Callable
from typing import Literal

logger = logging.getLogger(__name__)

MessageEvent = Literal["message_received", "message_sent"]
MessageHandler = Callable[[int], None]

_handlers: dict[MessageEvent, list[MessageHandler]] = {
    "message_received": [],
    "message_sent": [],
}


def subscribe(event: MessageEvent, handler: MessageHandler) -> None:
    if handler not in _handlers[event]:
        _handlers[event].append(handler)


def unsubscribe(event: MessageEvent, handler: MessageHandler) -> None:
    if handler in _handlers[event]:
        _handlers[event].remove(handler)


def publish(event: MessageEvent, message_id: int) -> None:
    for handler in list(_handlers[event]):
        try:
            handler(message_id)
        except Exception:
            logger.exception("%s handler %r failed for message %s", event, handler, message_id)
