"""The AI answering customers by itself, in conversations set to Auto-Send."""

import logging

from db.database import SessionLocal
from sqlalchemy import select

from integrations.ai_agent.router import generate_customer_response
from integrations.ai_agent.schemas import GenerateResponseRequest
from integrations.channels import facebook, instagram, whatsapp
from modules.conversations.models import Conversation, Message, utc_now

logger = logging.getLogger("uvicorn.error")

# The channels staff can reply on: how to send, and the name shown in errors.
CHANNELS = {
    "whatsapp": (whatsapp, "WhatsApp"),
    "facebook": (facebook, "Messenger"),
    "instagram": (instagram, "Instagram"),
}
# Replies here are only saved: WhatsApp is receive-only for now, and "test" has no channel.
STORE_ONLY = {"whatsapp", "test"}

TEST_CUSTOMER_ID = "test-customer"  # the Test Customer's platform_user_id


def auto_reply(conversation_id: int) -> None:
    """Answer the conversation's latest customer message, if the AI runs it.

    Runs after the webhook has answered Meta, so it never fails the webhook:
    every error is logged and swallowed.
    """
    try:
        with SessionLocal() as db:
            conversation = db.get(Conversation, conversation_id)
            if (
                conversation is None
                or conversation.ai_paused
                or conversation.status == "closed"
                or conversation.ai_mode != "auto_send"
                # Never a comment: the reply would be posted publicly.
                or conversation.is_comment
            ):
                return
            latest = db.scalars(
                select(Message)
                .where(Message.conversation_id == conversation_id)
                .order_by(Message.id.desc())
                .limit(1)
            ).first()
            if latest is None or latest.sender != "customer":
                return

            # The same checks and AI call as the console's "generate" button.
            result = generate_customer_response(
                conversation_id, GenerateResponseRequest(message_id=latest.id), db, None
            )
            reply = result.get("reply")
            if not reply:
                return

            conversation = db.get(Conversation, conversation_id)
            if conversation.platform not in STORE_ONLY:
                channel, _ = CHANNELS[conversation.platform]
                user_id = next(
                    i.platform_user_id
                    for i in conversation.customer.identities
                    if i.platform == conversation.platform
                )
                channel.send_text(user_id, reply)
            db.add(Message(conversation_id=conversation_id, sender="agent", text=reply))
            conversation.last_message_at = utc_now()
            db.commit()
    except Exception as error:  # noqa: BLE001  (see the docstring)
        # Only the kind of error: the message itself is a customer's words.
        logger.warning(
            "Auto-reply skipped for conversation %s: %s",
            conversation_id,
            getattr(error, "detail", None) or type(error).__name__,
        )
