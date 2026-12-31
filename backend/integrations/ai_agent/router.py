"""Authenticated REST endpoints for the OmniShop AI Agent."""

from typing import Annotated
import logging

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
from .service import ask_agent, build_response
from .localization import language, tr, is_reset_command, reset_reply, service_unavailable, image_unavailable
from .vision import decode_uploaded_image, ImageError
from .media import AIMessageImage
from .auto_reply import save_draft
from .conversation_safety import count_previous_abuse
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
            detail=tr(language(message), "Access denied", "غير مصرح بالوصول."),
        ) from error

    except ValueError as error:
        raise HTTPException(
            status_code=422,
            detail=tr(language(message), "Invalid AI request.", "طلب غير صالح للمساعد الذكي."),
        ) from error

    except Exception as error:
        logging.getLogger(__name__).warning("OmniShop AI request failed: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail=service_unavailable(language(message))) from None

    if result["action"] == "runtime_error":
        raise HTTPException(
            status_code=503,
            detail=result.get("reply") or service_unavailable(language(message)),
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

    if body.image is not None:
        try:
            image = decode_uploaded_image(body.image.data, body.image.mime_type)
        except ImageError as error:
            raise HTTPException(status_code=422, detail=image_unavailable(language(body.message))) from error
        return execute_request(
            actor=actor, message=body.message,
            admin_history=[item.model_dump() for item in body.history], image=image,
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

    if getattr(conversation, "is_comment", False):
        raise HTTPException(
            status_code=409,
            detail="Public comments require human review",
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

    cutoff = reset_boundary(db, conversation_id)
    if latest_message.id <= cutoff:
        if latest_message.id == cutoff and is_reset_command(latest_message.text) and not db.get(AIMessageImage, latest_message.id):
            # Retrying a reset draft should not reset a later message or call the LLM.
            return build_response(reset_reply(language(latest_message.text)), "reset_chat",
                                  conversation.ai_mode,
                                  count_previous_abuse(conversation_id, conversation.customer_id, latest_message.id))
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

    cutoff = reset_boundary(db, conversation_id)
    if latest_message_id != message_id or (message_id <= cutoff and not (
        result["action"] == "reset_chat" and cutoff == message_id
    )):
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
    if result["requires_review"]:
        save_draft(db, message_id, result["reply"])
        db.commit()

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
