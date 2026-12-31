"""Opt-in, best-effort automatic delivery for verified private channel messages.

A durable claim prevents duplicate automatic sends. A failed/ambiguous send is
not retried automatically; a human can inspect the inbox and reply.
"""
import logging
import os

from sqlalchemy import Column, ForeignKey, Integer, String, select
from sqlalchemy.exc import IntegrityError

from db.database import Base, SessionLocal
from integrations.channels import facebook, instagram, whatsapp
from modules.conversations.models import Conversation, Message, utc_now
from .guardrails import ActorContext
from .localization import is_reset_command, language, reset_reply, service_unavailable
from .service import ask_agent, build_response
from .session_reset import reset_boundary
from .media import AIMessageImage

logger = logging.getLogger(__name__)
CHANNELS = {"facebook": facebook, "instagram": instagram, "whatsapp": whatsapp}


class AIReplyAttempt(Base):
    __tablename__ = "ai_reply_attempts"

    message_id = Column(Integer, ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True)
    status = Column(String(20), nullable=False, default="claimed")


def enabled() -> bool:
    return os.getenv("OMNISHOP_ENABLE_AUTO_SEND", "").strip().lower() in {"1", "true", "yes"}


def _latest(db, conversation_id: int):
    return db.execute(select(Message).where(Message.conversation_id == conversation_id)
                      .order_by(Message.id.desc()).limit(1)).scalar_one_or_none()


def _conversation(db, conversation_id: int):
    return db.execute(select(Conversation).where(Conversation.id == conversation_id)
                      .with_for_update()).scalar_one_or_none()


def _eligible(conversation, *, allow_paused=False):
    return bool(conversation and not conversation.is_comment
                and conversation.status != "closed" and conversation.ai_mode == "auto_send"
                and (allow_paused or not conversation.ai_paused)
                and conversation.platform in CHANNELS)


def _mark(message_id: int, status: str):
    with SessionLocal() as db:
        attempt = db.get(AIReplyAttempt, message_id)
        if attempt:
            attempt.status = status
            db.commit()


def auto_reply(conversation_id: int, message_id: int) -> None:
    """Runs after the signed webhook transaction commits, in a worker thread."""
    if not enabled():
        return
    try:
        with SessionLocal() as db:
            conversation = _conversation(db, conversation_id)
            latest = _latest(db, conversation_id)
            if not _eligible(conversation) or not latest or latest.id != message_id or latest.sender != "customer":
                return
            cutoff = reset_boundary(db, conversation_id)
            already_reset = message_id == cutoff and is_reset_command(latest.text) and not db.get(AIMessageImage, message_id)
            if message_id <= cutoff and not already_reset:
                return
            if db.get(AIReplyAttempt, message_id):
                return
            customer_id, text = conversation.customer_id, latest.text
            db.add(AIReplyAttempt(message_id=message_id, status="claimed"))
            db.commit()
    except IntegrityError:
        return
    except Exception as error:
        logger.warning("OmniShop AI auto-reply claim failed: %s", type(error).__name__)
        return

    try:
        if already_reset:
            result = build_response(reset_reply(language(text)), "reset_chat", "auto_send")
        else:
            result = ask_agent(ActorContext(role="customer", customer_id=customer_id), text,
                               conversation_id, message_id)
    except PermissionError:
        try:
            _mark(message_id, "skipped")
        except Exception as error:
            logger.warning("OmniShop AI reply status failed: %s", type(error).__name__)
        return
    except Exception as error:
        logger.warning("OmniShop AI auto-reply failed: %s", type(error).__name__)
        result = build_response(service_unavailable(language(text)), "runtime_error", "auto_send")

    try:
        with SessionLocal() as db:
            conversation = _conversation(db, conversation_id)
            latest = _latest(db, conversation_id)
            cutoff = reset_boundary(db, conversation_id)
            attempt = db.get(AIReplyAttempt, message_id)
            if attempt is None:
                return
            # Recheck after generation, including the human-mode decision and reset boundary.
            if (not _eligible(conversation, allow_paused=result["action"] == "pause_ai")
                    or not latest or latest.id != message_id or latest.sender != "customer"
                    or (message_id <= cutoff and not (result["action"] == "reset_chat" and cutoff == message_id))
                    or result["requires_review"] or not result.get("reply")):
                attempt.status = "skipped"
                db.commit()
                return
            identity = next((i.platform_user_id for i in conversation.customer.identities
                             if i.platform == conversation.platform), None)
            if not identity:
                attempt.status = "failed"
                db.commit()
                return

            reply = result["reply"]
            try:
                CHANNELS[conversation.platform].send_text(identity, reply)
            except Exception as error:
                logger.warning("OmniShop AI channel delivery failed: %s", type(error).__name__)
                attempt.status = "delivery_unknown"
                db.commit()
                return
            db.add(Message(conversation_id=conversation_id, sender="agent", text=reply))
            conversation.last_message_at = utc_now()
            attempt.status = "sent"
            db.commit()
    except Exception as error:
        logger.warning("OmniShop AI delivery persistence failed: %s", type(error).__name__)
        # The claim remains: never automatically repeat a potentially delivered message.
