"""Persistent conversation safety using existing backend models."""

from sqlalchemy import select

from db.database import SessionLocal
from modules.conversations.models import Conversation, Message

from .guardrails import detect_abuse
from .session_reset import reset_boundary
from .media import AIMessageImage
from .vision import ImageReference


def verify_current_message(
    conversation_id: int,
    customer_id: int,
    message_id: int,
    message: str,
) -> ImageReference | None:
    """Verify ownership and return only the image reference attached to this exact message."""

    with SessionLocal() as db:
        statement = (
            select(Message)
            .join(
                Conversation,
                Conversation.id == Message.conversation_id,
            )
            .where(
                Conversation.id == conversation_id,
                Conversation.customer_id == customer_id,
                Message.id == message_id,
                Message.sender == "customer",
            )
        )

        stored = db.execute(statement).scalar_one_or_none()

        if stored is None or message_id <= reset_boundary(db, conversation_id):
            raise PermissionError("Message not available.")

        if getattr(stored.conversation, "is_comment", False):
            raise PermissionError("Private conversation required.")

        if stored.text.strip() != message.strip():
            raise PermissionError("Message content mismatch.")

        image = db.get(AIMessageImage, message_id)
        return ImageReference(image.platform, image.reference) if image else None


def count_previous_abuse(
    conversation_id: int,
    customer_id: int,
    before_message_id: int,
) -> int:
    """Count previous abusive messages in the conversation."""

    with SessionLocal() as db:
        statement = (
            select(Message.text)
            .join(
                Conversation,
                Conversation.id == Message.conversation_id,
            )
            .where(
                Conversation.id == conversation_id,
                Conversation.customer_id == customer_id,
                Message.sender == "customer",
                Message.id < before_message_id,
            )
            .order_by(Message.id)
        )

        messages = db.execute(statement).scalars()

        return sum(1 for message in messages if detect_abuse(message or ""))


def pause_customer_ai(
    conversation_id: int,
    customer_id: int,
) -> bool:
    """Persist the AI pause without closing human support."""

    with SessionLocal() as db:
        statement = (
            select(Conversation)
            .where(
                Conversation.id == conversation_id,
                Conversation.customer_id == customer_id,
            )
            .with_for_update()
        )

        conversation = db.execute(statement).scalar_one_or_none()

        if conversation is None:
            raise PermissionError("Conversation not available.")

        if conversation.status == "closed":
            return False

        if conversation.ai_paused:
            return True

        conversation.ai_paused = True

        db.commit()

        return True
