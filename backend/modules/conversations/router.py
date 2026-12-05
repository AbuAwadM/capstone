from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from modules.auth.dependencies import CurrentUser, get_current_user
from modules.conversations import events, service
from modules.conversations.models import Conversation
from modules.conversations.schemas import (
    ConversationDetail,
    ConversationOut,
    ConversationUpdate,
    MessageCreate,
    MessageOut,
)

DbSession = Annotated[Session, Depends(get_db)]

# Every route here needs a logged-in user.
router = APIRouter(
    prefix="/conversations",
    tags=["conversations"],
    dependencies=[Depends(get_current_user)],
)


def _get_or_404(db: Session, conversation_id: int) -> Conversation:
    conversation = service.get_conversation(db, conversation_id)
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conversation


@router.get("", response_model=list[ConversationOut])
def list_conversations(db: DbSession):
    """Inbox list: every conversation with its customer, newest activity first."""
    return service.list_conversations(db)


@router.get("/{conversation_id}", response_model=ConversationDetail)
def get_conversation(conversation_id: int, db: DbSession):
    """An open conversation: its customer and every message, oldest first."""
    return _get_or_404(db, conversation_id)


@router.patch("/{conversation_id}", response_model=ConversationOut)
def update_conversation(conversation_id: int, changes: ConversationUpdate, db: DbSession):
    """Change status, AI mode or Human Mode (ai_paused). Only the fields sent change."""
    return service.update_conversation(db, _get_or_404(db, conversation_id), changes)


@router.post(
    "/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=status.HTTP_201_CREATED,
)
def send_message(
    conversation_id: int,
    body: MessageCreate,
    db: DbSession,
    user: CurrentUser,
    background_tasks: BackgroundTasks,
):
    """Reply to the customer on the conversation's platform.

    The reply is always saved. If the platform refuses it or isn't connected,
    it comes back with status "failed" and the reason in `error`.
    """
    conversation = _get_or_404(db, conversation_id)
    message = service.send_reply(db, conversation, body.text, sender="agent", author=user)
    if message.status == "sent":
        background_tasks.add_task(events.publish, "message_sent", message.id)
    return message
