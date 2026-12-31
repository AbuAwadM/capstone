from typing import Annotated

import httpx
from db.database import get_db
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from integrations.channels import facebook, instagram, whatsapp
from modules.auth.dependencies import LOGGED_IN, CurrentAgent, permissions_for
from modules.conversations.models import Conversation, Message, ProcessedWebhook, utc_now
from modules.conversations.schemas import (
    ConversationDetail,
    ConversationOut,
    ConversationUpdate,
    MessageCreate,
    MessageOut,
)

DbSession = Annotated[Session, Depends(get_db)]

# The channels staff can reply on: how to send, and the name shown in errors.
CHANNELS = {
    "whatsapp": (whatsapp, "WhatsApp"),
    "facebook": (facebook, "Messenger"),
    "instagram": (instagram, "Instagram"),
}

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
    return conversation


@router.post("/{conversation_id}/messages", response_model=MessageOut, status_code=201)
def send_message(conversation_id: int, body: MessageCreate, db: DbSession):
    """Send a reply to the customer, then save it. A comment gets a public reply."""
    conversation = db.get(Conversation, conversation_id)
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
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
    conversation = db.get(Conversation, conversation_id)
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    changes = body.model_dump(exclude_unset=True, exclude_none=True)
    if {"ai_mode", "ai_paused"} & changes.keys() and "switchAiMode" not in permissions_for(agent):
        raise HTTPException(status_code=403, detail="You don't have permission to do this")
    for field, value in changes.items():
        setattr(conversation, field, value)
    db.commit()
    return conversation
