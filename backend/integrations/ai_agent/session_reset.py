"""Durable AI context boundary; preserve the inbox and all business records."""

from sqlalchemy import Column, ForeignKey, Integer, func, select
from sqlalchemy.orm import Session

from db.database import Base
from modules.conversations.models import Conversation, Message


class ConversationReset(Base):
    __tablename__ = "ai_conversation_resets"

    conversation_id = Column(
        Integer, ForeignKey("conversations.id", ondelete="CASCADE"), primary_key=True
    )
    through_message_id = Column(Integer, nullable=False, default=0)


def reset_boundary(db: Session, conversation_id: int) -> int:
    row = db.get(ConversationReset, conversation_id)
    return row.through_message_id if row is not None else 0


def reset_context(db: Session, conversation: Conversation) -> int:
    """Caller holds the conversation row lock and owns the commit."""
    cutoff = (
        db.scalar(
            select(func.max(Message.id)).where(
                Message.conversation_id == conversation.id
            )
        )
        or 0
    )
    row = db.get(ConversationReset, conversation.id)
    if row is None:
        db.add(
            ConversationReset(
                conversation_id=conversation.id, through_message_id=cutoff
            )
        )
    else:
        row.through_message_id = max(row.through_message_id, cutoff)
        cutoff = row.through_message_id
    return cutoff


def reset_customer_command(customer_id: int, conversation_id: int, message_id: int) -> int:
    """A stored explicit reset from its own customer; never resumes paused AI."""
    from db.database import SessionLocal
    from .localization import is_reset_command
    from .media import AIMessageImage

    with SessionLocal() as db:
        conversation = db.execute(
            select(Conversation)
            .where(Conversation.id == conversation_id, Conversation.customer_id == customer_id)
            .with_for_update()
        ).scalar_one_or_none()
        if (conversation is None or conversation.status == "closed"
                or conversation.ai_paused or getattr(conversation, "is_comment", False)):
            raise PermissionError("Conversation not available.")
        latest = db.execute(select(Message).where(Message.conversation_id == conversation_id)
                            .order_by(Message.id.desc()).limit(1)).scalar_one_or_none()
        if (latest is None or latest.id != message_id or latest.sender != "customer"
                or not is_reset_command(latest.text) or db.get(AIMessageImage, message_id) is not None
                or message_id < reset_boundary(db, conversation_id)):
            raise PermissionError("Reset requires the latest customer message.")
        cutoff = reset_context(db, conversation)
        db.commit()
        return cutoff
