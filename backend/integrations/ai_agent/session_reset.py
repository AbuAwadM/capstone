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
