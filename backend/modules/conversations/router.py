from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from modules.auth.dependencies import LOGGED_IN
from modules.conversations.models import Conversation
from modules.conversations.schemas import ConversationDetail, ConversationOut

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
    query = db.query(Conversation).options(joinedload(Conversation.customer))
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
