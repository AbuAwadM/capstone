from typing import Annotated

import httpx
from db.database import get_db
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from integrations.ai_agent.auto_reply import AIReplyAttempt, auto_reply, current_draft
from modules.auth.dependencies import LOGGED_IN, CurrentAgent, permissions_for
from modules.conversations.models import Conversation, Message, ProcessedWebhook, utc_now
from modules.conversations.service import CHANNELS, TEST_CUSTOMER_ID
from modules.conversations.schemas import (
    AIDraft,
    ConversationDetail,
    ConversationOut,
    ConversationUpdate,
    MessageCreate,
    MessageOut,
)
from modules.customers.service import get_or_create_from_channel

DbSession = Annotated[Session, Depends(get_db)]

# Every human agent can reply to customers, so a login is all the inbox needs.
router = APIRouter(
    prefix="/conversations",
    tags=["conversations"],
    dependencies=[LOGGED_IN],
)


@router.get("", response_model=list[ConversationOut])
def list_conversations(db: DbSession, customer_id: int | None = None):
    """Inbox list: every conversation with its customer, newest activity first.

    Pass ?customer_id= for one customer's conversations (the customer side panel).
    """
    query = db.query(Conversation).options(
        joinedload(Conversation.customer), joinedload(Conversation.comment_thread)
    )
    if customer_id is not None:
        query = query.filter(Conversation.customer_id == customer_id)
    return query.order_by(Conversation.last_message_at.desc()).all()


@router.post("/test-customer", response_model=ConversationOut)
def get_test_conversation(db: DbSession):
    """The Test Customer's chat (made the first time): try the AI as if you were a customer."""
    customer = get_or_create_from_channel(db, "test", TEST_CUSTOMER_ID, "Test Customer")
    db.flush()
    conversation = (
        db.query(Conversation)
        .filter_by(customer_id=customer.id, platform="test")
        .order_by(Conversation.id)
        .first()
    )
    if conversation is None:
        conversation = Conversation(
            customer=customer, title="Test Customer", platform="test", ai_mode="auto_send"
        )
        db.add(conversation)
    db.commit()
    return conversation


@router.post(
    "/{conversation_id}/customer-messages", response_model=MessageOut, status_code=201
)
def add_test_customer_message(
    conversation_id: int, body: MessageCreate, db: DbSession, background: BackgroundTasks
):
    """Write as the Test Customer: saved as their message, then the AI may answer."""
    conversation = db.get(Conversation, conversation_id)
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if conversation.platform != "test":
        raise HTTPException(status_code=400, detail="Only the Test Customer's chat")
    message = Message(conversation_id=conversation.id, sender="customer", text=body.text)
    conversation.last_message_at = utc_now()
    conversation.status = "open"
    db.add(message)
    db.commit()
    background.add_task(auto_reply, conversation.id, message.id)
    return message


@router.get("/{conversation_id}", response_model=ConversationDetail)
def get_conversation(conversation_id: int, db: DbSession):
    """An open conversation: its customer and every message, oldest first."""
    conversation = (
        db.query(Conversation)
        .options(
            joinedload(Conversation.customer),
            joinedload(Conversation.messages),
        )
        .filter(Conversation.id == conversation_id)
        .first()
    )
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    detail = ConversationDetail.model_validate(conversation)
    draft = current_draft(db, conversation)
    detail.ai_draft = AIDraft(**draft) if draft else None
    return detail


@router.delete("/{conversation_id}/ai-draft/{message_id}", status_code=204)
def discard_ai_draft(conversation_id: int, message_id: int, db: DbSession):
    """Review First: throw away the AI's draft for this message."""
    message = db.get(Message, message_id)
    if message is None or message.conversation_id != conversation_id:
        raise HTTPException(status_code=404, detail="Message not found")
    attempt = db.get(AIReplyAttempt, message_id)
    if attempt is not None and attempt.status in ("draft", "claimed"):
        attempt.status, attempt.reply = "discarded", None
        db.commit()


@router.post("/{conversation_id}/messages", response_model=MessageOut, status_code=201)
def send_message(conversation_id: int, body: MessageCreate, db: DbSession):
    """Send a reply to the customer, then save it. A comment gets a public reply."""
    conversation = db.execute(select(Conversation).where(Conversation.id == conversation_id).with_for_update()).scalar_one_or_none()
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if body.ai_source_message_id is not None:
        from integrations.ai_agent.session_reset import reset_boundary
        from integrations.ai_agent.localization import is_reset_command
        from integrations.ai_agent.media import AIMessageImage
        latest = db.execute(select(Message).where(Message.conversation_id == conversation_id)
                            .order_by(Message.id.desc()).limit(1)).scalar_one_or_none()
        cutoff = reset_boundary(db, conversation_id)
        if (not latest or latest.id != body.ai_source_message_id or latest.sender != "customer"
                or conversation.status == "closed" or conversation.ai_paused or conversation.is_comment
                or conversation.ai_mode != "review_first"
                or (latest.id <= cutoff and not (latest.id == cutoff and is_reset_command(latest.text) and not db.get(AIMessageImage, latest.id)))):
            raise HTTPException(status_code=409, detail="The AI draft is no longer current. Generate a new response.")
    if conversation.platform not in CHANNELS:
        raise HTTPException(status_code=400, detail="This channel isn't connected yet")

    channel, channel_name = CHANNELS[conversation.platform]
    try:
        if conversation.comment_thread:
            reply_id = channel.reply_to_comment(conversation.comment_thread.comment_id, body.text)
            # Meta may send our own reply back as a new comment: mark it as already saved.
            if reply_id and not db.get(ProcessedWebhook, reply_id):
                db.add(ProcessedWebhook(message_id=reply_id))
        else:
            user_id = next(
                i.platform_user_id
                for i in conversation.customer.identities
                if i.platform == conversation.platform
            )
            channel.send_text(user_id, body.text)
    except httpx.HTTPError as error:
        raise HTTPException(
            status_code=502, detail=f"{channel_name} didn't accept the message"
        ) from error

    message = Message(conversation_id=conversation.id, sender="agent", text=body.text)
    conversation.last_message_at = utc_now()
    conversation.status = "open"
    db.add(message)
    db.commit()
    return message


@router.patch("/{conversation_id}", response_model=ConversationOut)
def update_conversation(
    conversation_id: int, body: ConversationUpdate, db: DbSession, agent: CurrentAgent
):
    """Save changes from the conversation header, e.g. Resolve."""
    conversation = db.execute(select(Conversation).where(Conversation.id == conversation_id).with_for_update()).scalar_one_or_none()
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    if {"ai_mode", "ai_paused"} & changes.keys() and "switchAiMode" not in permissions_for(agent):
        raise HTTPException(status_code=403, detail="You don't have permission to do this")
    for field, value in changes.items():
        setattr(conversation, field, value)
    db.commit()
    return conversation
