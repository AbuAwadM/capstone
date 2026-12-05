"""Conversations and messages: the rules shared by the API, webhooks and (later) the AI agent.

Nothing here knows about a specific platform. Inbound messages arrive already
translated into InboundMessage by a channel adapter, and replies go out
through whichever adapter is connected for the conversation's platform.
"""

from datetime import UTC, datetime

from integrations.channels.base import ChannelError, InboundMessage
from integrations.channels.registry import get_adapter
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from modules.auth.models import User
from modules.conversations.models import Conversation, Message
from modules.conversations.schemas import ConversationUpdate, Sender
from modules.customers.models import Customer, CustomerIdentity

PLATFORM_LABELS = {
    "whatsapp": "WhatsApp",
    "instagram": "Instagram",
    "facebook": "Facebook",
    "telegram": "Telegram",
}

TITLE_LENGTH = 60


def _title_from(text: str) -> str:
    """A new conversation's title: the start of the customer's first message."""
    line = " ".join(text.split())
    if len(line) <= TITLE_LENGTH:
        return line or "New conversation"
    return line[: TITLE_LENGTH - 1].rstrip() + "…"


def _as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


# ---------- Reading ----------


def list_conversations(db: Session) -> list[Conversation]:
    """Every conversation with its customer, newest activity first."""
    return (
        db.query(Conversation)
        .options(joinedload(Conversation.customer))
        .order_by(Conversation.last_message_at.desc())
        .all()
    )


def get_conversation(db: Session, conversation_id: int) -> Conversation | None:
    """A conversation with its customer and every message, oldest first."""
    return (
        db.query(Conversation)
        .options(
            joinedload(Conversation.customer),
            joinedload(Conversation.messages),
        )
        .filter(Conversation.id == conversation_id)
        .first()
    )


# ---------- Changing ----------


def update_conversation(
    db: Session, conversation: Conversation, changes: ConversationUpdate
) -> Conversation:
    """Apply the fields the console sent (status, AI mode, Human Mode, title)."""
    for field, value in changes.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(conversation, field, value)
    db.commit()
    db.refresh(conversation)
    return conversation


def receive_message(db: Session, inbound: InboundMessage) -> Message | None:
    """Store a customer's message from any channel.

    Finds or creates the customer (by their platform identity) and their
    conversation on that platform, which reopens if it was closed.
    Returns None if this message was already stored (a webhook sent twice).
    """
    if db.query(Message.id).filter(Message.external_id == inbound.external_id).first():
        return None

    identity = (
        db.query(CustomerIdentity)
        .filter(
            CustomerIdentity.platform == inbound.platform,
            CustomerIdentity.platform_user_id == inbound.platform_user_id,
        )
        .first()
    )
    if identity is None:
        # Customers are only ever created here, when someone first writes in.
        customer = Customer(name=inbound.display_name[:100])
        identity = CustomerIdentity(
            customer=customer,
            platform=inbound.platform,
            platform_user_id=inbound.platform_user_id,
            username=(inbound.username or inbound.display_name)[:100],
        )
        db.add(identity)
    customer = identity.customer

    # One running conversation per customer and platform: new messages join the latest one.
    conversation = None
    if customer.id is not None:
        conversation = (
            db.query(Conversation)
            .filter(
                Conversation.customer_id == customer.id,
                Conversation.platform == inbound.platform,
            )
            .order_by(Conversation.last_message_at.desc())
            .first()
        )
    if conversation is None:
        conversation = Conversation(
            customer=customer,
            platform=inbound.platform,
            title=_title_from(inbound.text),
            last_message_at=inbound.sent_at,
        )
        db.add(conversation)
    elif conversation.status == "closed":
        conversation.status = "open"

    sent_at = _as_utc(inbound.sent_at)
    if conversation.last_message_at is None or sent_at > _as_utc(conversation.last_message_at):
        conversation.last_message_at = sent_at

    message = Message(
        conversation=conversation,
        sender="customer",
        text=inbound.text,
        created_at=sent_at,
        status="received",
        external_id=inbound.external_id,
    )
    db.add(message)
    try:
        db.commit()
    except IntegrityError:
        # The same message arrived twice at the same moment; the other copy won.
        db.rollback()
        return None
    db.refresh(message)
    return message


def send_reply(
    db: Session,
    conversation: Conversation,
    text: str,
    *,
    sender: Sender = "agent",
    author: User | None = None,
) -> Message:
    """Save a reply and deliver it through the conversation's channel.

    Used by the Agent Console (sender="agent") and, later, by the AI agent
    (sender="ai"). The reply is saved before sending, so it's never lost; if
    delivery fails it's kept with status "failed" and the reason in `error`.
    A reply reopens a closed conversation and moves it to the top of the inbox.
    """
    message = Message(
        conversation=conversation,
        sender=sender,
        text=text,
        status="pending",
        author_id=author.id if author else None,
    )
    db.add(message)
    conversation.last_message_at = datetime.now(UTC)
    conversation.status = "open"
    db.commit()

    label = PLATFORM_LABELS.get(conversation.platform, conversation.platform)
    adapter = get_adapter(conversation.platform)
    identity = next(
        (i for i in conversation.customer.identities if i.platform == conversation.platform),
        None,
    )
    if adapter is None:
        message.status, message.error = "failed", f"{label} isn't connected."
    elif identity is None:
        message.status = "failed"
        message.error = f"This customer has no {label} account to reply to."
    else:
        try:
            message.external_id = adapter.send_text(identity.platform_user_id, text)
            message.status = "sent"
        except ChannelError as error:
            message.status, message.error = "failed", str(error)[:500]

    db.commit()
    db.refresh(message)
    return message
