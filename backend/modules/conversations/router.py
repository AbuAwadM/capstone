from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from modules.conversations.models import Conversation
from modules.conversations.schemas import ConversationDetail, ConversationOut

DbSession = Annotated[Session, Depends(get_db)]

router = APIRouter(
    prefix="/conversations",
    tags=["conversations"],
)


@router.get("", response_model=list[ConversationOut])
def list_conversations(db: DbSession):
    """Inbox list: every conversation with its customer, newest activity first."""
    return (
        db.query(Conversation)
        .options(joinedload(Conversation.customer))
        .order_by(Conversation.last_message_at.desc())
        .all()
    )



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
