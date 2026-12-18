from datetime import UTC, datetime

from db.database import Base
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship


def utc_now() -> datetime:
    return datetime.now(UTC)


class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False)
    title = Column(String(200), nullable=False)
    # The allowed values for these string columns are listed in schemas.py.
    platform = Column(String(20), nullable=False)
    status = Column(String(20), nullable=False, default="open")
    ai_mode = Column(String(20), nullable=False, default="review_first")
    ai_paused = Column(Boolean, nullable=False, default=False)
    # Stored on the conversation so the inbox can sort without reading every message.
    last_message_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)

    # Relationships let you write `conversation.customer` and `conversation.messages`.
    customer = relationship("Customer", back_populates="conversations")
    messages = relationship(
        "Message",
        back_populates="conversation",
        order_by="Message.id",
        cascade="all, delete-orphan",
    )
    # Set only when the conversation is a public comment, not a private chat.
    comment_thread = relationship(
        "CommentThread", back_populates="conversation", uselist=False, cascade="all, delete-orphan"
    )

    @property
    def is_comment(self) -> bool:
        return self.comment_thread is not None


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"), nullable=False)
    sender = Column(String(20), nullable=False)  # "customer" or "agent"
    text = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)

    conversation = relationship("Conversation", back_populates="messages")


class CommentThread(Base):
    """Marks a conversation as a comment on a post, and says which comment to reply to.

    A table of its own, because create_all can't add columns to conversations on Neon.
    """

    __tablename__ = "comment_threads"
    __table_args__ = (UniqueConstraint("platform", "comment_id"),)

    conversation_id = Column(Integer, ForeignKey("conversations.id"), primary_key=True)
    platform = Column(String(20), nullable=False)
    comment_id = Column(String(200), nullable=False)
    post_id = Column(String(200), nullable=True)

    conversation = relationship("Conversation", back_populates="comment_thread")


class ProcessedWebhook(Base):
    """Channel message and comment IDs already saved. Meta can deliver the same one twice."""

    __tablename__ = "processed_webhooks"

    message_id = Column(String(200), primary_key=True)
