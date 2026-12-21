"""Authenticated REST endpoints for the OmniShop AI Agent."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy import select
from sqlalchemy.orm import Session

from db.database import get_db

from modules.auth.dependencies import (
    CurrentAdmin,
    CurrentAgent,
    LOGGED_IN,
    allow,
    permissions_for,
)

from modules.conversations.models import Conversation, Message

from .guardrails import ActorContext
from .schemas import (
    AIRequest,
    AIResponse,
    GenerateResponseRequest,
    AIModeRequest,
    AIPauseRequest,
    AIConversationState,
    AIResetResponse,
)
from .service import ask_agent
from .session_reset import reset_boundary, reset_context


DbSession = Annotated[Session, Depends(get_db)]
ConversationID = Annotated[int, Path(gt=0)]

router = APIRouter(
    prefix="/ai",
    tags=["AI Agent"],
    dependencies=[LOGGED_IN],
)


def get_conversation_or_404(
    db: Session,
    conversation_id: int,
    *,
    lock: bool = False,
) -> Conversation:

    statement = select(Conversation).where(Conversation.id == conversation_id)

    if lock:
        statement = statement.with_for_update()

    conversation = db.execute(statement).scalar_one_or_none()

    if conversation is None:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    return conversation


def conversation_state(
    conversation: Conversation,
) -> AIConversationState:

    return AIConversationState(
        conversation_id=conversation.id,
        ai_mode=conversation.ai_mode,
        ai_paused=conversation.ai_paused,
    )


def execute_request(
    actor: ActorContext,
    message: str,
    **kwargs,
) -> dict:

    try:
        result = ask_agent(
            actor=actor,
            message=message,
            **kwargs,
        )

    except PermissionError as error:
        raise HTTPException(
            status_code=403,
            detail="Access denied",
        ) from error

    except ValueError as error:
        raise HTTPException(
            status_code=422,
            detail=str(error),
        ) from error

    if result["action"] == "runtime_error":
        raise HTTPException(
            status_code=503,
            detail="AI service temporarily unavailable",
        )

    return result


@router.post(
    "/ask",
    response_model=AIResponse,
)
def ask_business_assistant(
    body: AIRequest,
    agent: CurrentAdmin,
):
    """Ask authorized business questions as a logged-in administrator."""

    actor = ActorContext(
        role=agent.role,
        agent_id=agent.id,
        permissions=frozenset(permissions_for(agent)),
    )

    return execute_request(
        actor=actor,
        message=body.message,
        admin_history=[item.model_dump() for item in body.history],
    )


@router.post(
    "/conversations/{conversation_id}/generate",
    response_model=AIResponse,
)
def generate_customer_response(
    conversation_id: ConversationID,
    body: GenerateResponseRequest,
    db: DbSession,
    agent: CurrentAgent,
):
    """Generate a response to the latest stored customer message."""

    conversation = get_conversation_or_404(
        db,
        conversation_id,
    )

    if conversation.status == "closed":
        raise HTTPException(
            status_code=409,
            detail="Conversation is closed",
        )

    if conversation.ai_paused:
        raise HTTPException(
            status_code=409,
            detail="AI is paused",
        )

    latest_message = db.execute(
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.id.desc())
        .limit(1)
    ).scalar_one_or_none()

    if (
        latest_message is None
        or latest_message.id != body.message_id
        or latest_message.sender != "customer"
    ):
        raise HTTPException(
            status_code=409,
            detail="The latest message must be the selected customer message",
        )

    if latest_message.id <= reset_boundary(db, conversation_id):
        raise HTTPException(status_code=409, detail="Start with a new customer message")

    customer_id = conversation.customer_id
    message_id = latest_message.id
    message_text = latest_message.text

    # End the read transaction before the AI service opens
    # its own database sessions.
    db.rollback()

    actor = ActorContext(
        role="customer",
        customer_id=customer_id,
    )

    result = execute_request(
        actor=actor,
        message=message_text,
        conversation_id=conversation_id,
        current_message_id=message_id,
    )

    db.expire_all()

    conversation = get_conversation_or_404(
        db,
        conversation_id,
    )

    latest_message_id = db.execute(
        select(Message.id)
        .where(Message.conversation_id == conversation_id)
        .order_by(Message.id.desc())
        .limit(1)
    ).scalar_one_or_none()

    if latest_message_id != message_id or message_id <= reset_boundary(
        db, conversation_id
    ):
        raise HTTPException(
            status_code=409,
            detail="A newer message arrived. Generate a new response.",
        )

    if conversation.status == "closed":
        raise HTTPException(
            status_code=409,
            detail="Conversation is closed",
        )

    if conversation.ai_paused and result["action"] != "pause_ai":
        raise HTTPException(
            status_code=409,
            detail="AI is paused",
        )

    result["ai_mode"] = conversation.ai_mode
    result["requires_review"] = (
        conversation.ai_mode == "review_first" and result["reply"] is not None
    )

    return result


@router.patch(
    "/conversations/{conversation_id}/mode",
    response_model=AIConversationState,
    dependencies=[allow("switchAiMode")],
)
def switch_ai_mode(
    conversation_id: ConversationID,
    body: AIModeRequest,
    db: DbSession,
):

    conversation = get_conversation_or_404(
        db,
        conversation_id,
        lock=True,
    )

    if conversation.status == "closed":
        raise HTTPException(
            status_code=409,
            detail="Conversation is closed",
        )

    conversation.ai_mode = body.ai_mode

    db.commit()
    db.refresh(conversation)

    return conversation_state(conversation)


@router.patch(
    "/conversations/{conversation_id}/pause",
    response_model=AIConversationState,
    dependencies=[allow("switchAiMode")],
)
def pause_or_resume_ai(
    conversation_id: ConversationID,
    body: AIPauseRequest,
    db: DbSession,
):

    conversation = get_conversation_or_404(
        db,
        conversation_id,
        lock=True,
    )

    if conversation.status == "closed":
        raise HTTPException(
            status_code=409,
            detail="Conversation is closed",
        )

    conversation.ai_paused = body.ai_paused

    db.commit()
    db.refresh(conversation)

    return conversation_state(conversation)


@router.post(
    "/conversations/{conversation_id}/reset",
    response_model=AIResetResponse,
    dependencies=[allow("switchAiMode")],
)
def reset_customer_chat(conversation_id: ConversationID, db: DbSession):
    """Start a fresh AI context without deleting messages or changing identity."""
    conversation = get_conversation_or_404(db, conversation_id, lock=True)
    if conversation.status == "closed":
        raise HTTPException(status_code=409, detail="Conversation is closed")
    cutoff = reset_context(db, conversation)
    db.commit()
    return {"conversation_id": conversation_id, "reset_through_message_id": cutoff}
