"""Incoming WhatsApp, Messenger, Instagram and comment events.

Meta calls these routes, so they have no login: the signature proves who sent them.
"""

import hashlib
import hmac
import json
import logging
from collections.abc import Callable, Iterable
from typing import Annotated

from core.config import settings
from db.database import get_db
from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
)
from sqlalchemy.exc import DataError, IntegrityError
from sqlalchemy.orm import Session

from integrations.channels import facebook, instagram
from integrations.ai_agent.media import AIMessageImage, channel_image_reference
from integrations.ai_agent.vision import ImageReference
from integrations.ai_agent.localization import is_reset_command
from integrations.ai_agent.session_reset import reset_context
from integrations.ai_agent.auto_reply import auto_reply
from integrations.channels.whatsapp import signature_is_valid
from modules.conversations.models import (
    CommentThread,
    Conversation,
    Message,
    ProcessedWebhook,
    utc_now,
)
from modules.customers.models import Customer, CustomerIdentity
from modules.customers.service import get_or_create_from_channel

logger = logging.getLogger("uvicorn.error")

router = APIRouter(prefix="/webhooks", tags=["webhooks"])


# ---------- Is it really Meta? ----------


async def raw_body(request: Request) -> bytes:
    return await request.body()


def signed_with(secret_name: str):
    """A dependency: the JSON Meta sent, once its signature is checked with this app secret."""

    def signed_body(
        body: Annotated[bytes, Depends(raw_body)],
        signature: Annotated[str, Header(alias="X-Hub-Signature-256")] = "",
    ) -> dict:
        if not signature_is_valid(body, signature, getattr(settings, secret_name)):
            raise HTTPException(status_code=403, detail="Wrong signature")
        try:
            data = json.loads(body)
        except ValueError:
            data = None
        if not isinstance(data, dict):
            raise HTTPException(status_code=400, detail="Not a webhook")
        return data

    return Depends(signed_body)


# WhatsApp has its own Meta app. Messenger, Instagram and comments share another one.
WhatsAppBody = Annotated[dict, signed_with("WHATSAPP_APP_SECRET")]
MetaBody = Annotated[dict, signed_with("META_APP_SECRET")]
DbSession = Annotated[Session, Depends(get_db)]
VerifyToken = Annotated[str, Query(alias="hub.verify_token")]
Challenge = Annotated[str, Query(alias="hub.challenge")]


def answer_challenge(token: str, challenge: str, expected: str) -> Response:
    """Meta calls the GET routes once, when you save the webhook URL."""
    if not expected or not hmac.compare_digest(token.encode(), expected.encode()):
        raise HTTPException(status_code=403, detail="Wrong verify token")
    return Response(challenge, media_type="text/plain")


@router.get("/whatsapp")
def verify_whatsapp(token: VerifyToken, challenge: Challenge):
    return answer_challenge(token, challenge, settings.WHATSAPP_VERIFY_TOKEN)


@router.get("/facebook")
@router.get("/instagram")
def verify_meta(token: VerifyToken, challenge: Challenge):
    return answer_challenge(token, challenge, settings.META_VERIFY_TOKEN)


# ---------- Receiving ----------


@router.post("/whatsapp")
def receive_whatsapp(body: WhatsAppBody, db: DbSession, background: BackgroundTasks):
    values = [c.get("value", {}) for e in body.get("entry", []) for c in e.get("changes", [])]
    for value in values:
        contacts = value.get("contacts", [])
        save_each(
            db,
            "whatsapp",
            value.get("messages", []),
            lambda message, contacts=contacts: save_whatsapp_message(db, contacts, message),
            background,
        )
    return {"status": "ok"}


@router.post("/facebook")
def receive_facebook(body: MetaBody, db: DbSession, background: BackgroundTasks):
    return receive_meta(db, body, "facebook", facebook, background)


@router.post("/instagram")
def receive_instagram(body: MetaBody, db: DbSession, background: BackgroundTasks):
    return receive_meta(db, body, "instagram", instagram, background)


def receive_meta(
    db: Session, body: dict, platform: str, channel, background: BackgroundTasks
) -> dict:
    """Messenger and Instagram use the same format: chats in "messaging", comments in "changes"."""
    for entry in body.get("entry", []):
        save_each(
            db,
            platform,
            entry.get("messaging", []),
            lambda event: save_chat_event(db, platform, channel, event),
            background,
        )
        own_id = entry.get("id")  # our Page or Instagram account
        save_each(
            db,
            platform,
            entry.get("changes", []),
            lambda change, own_id=own_id: save_comment_event(db, platform, own_id, change),
        )
    return {"status": "ok"}


def save_each(
    db: Session,
    platform: str,
    events: Iterable,
    save: Callable,
    background: BackgroundTasks | None = None,
) -> None:
    """Save events one by one, so a bad one doesn't lose the others or make Meta resend them all.

    With `background`, the AI then answers what save() returned: (conversation ID, message ID).
    Database outages aren't caught: they answer 500, and Meta tries again later.
    """
    saved = []
    for event in events:
        try:
            with db.begin_nested():
                item = save(event)
            if item is not None:
                saved.append(item)
        except IntegrityError:
            pass  # Meta sent it twice at the same moment; the other request saved it
        except (KeyError, TypeError, AttributeError, ValueError, DataError) as error:
            # Only the kind of error: the event itself holds a customer's message.
            logger.warning("Skipped a %s event: %s", platform, type(error).__name__)
    db.commit()
    # The AI writes its reply once Meta has its 200: Meta wants an answer within seconds.
    if background is not None:
        for conversation_id, message_id in saved:
            background.add_task(auto_reply, conversation_id, message_id)


# ---------- Private chats ----------


def save_whatsapp_message(
    db: Session, contacts: list[dict], message: dict
) -> tuple[int, int] | None:
    phone = message.get("from")
    if not phone or not is_new(db, message["id"]):
        return  # no phone number to reply to, or already saved
    names = {c.get("wa_id"): c["profile"]["name"] for c in contacts}
    image = None
    if message["type"] == "text":
        text = message["text"]["body"]
    elif message["type"] == "image":
        payload = message.get("image") or {}
        image = channel_image_reference("whatsapp", payload.get("id"))
        text = (payload.get("caption") or "[image message]") if image else "[image message]"
    else:
        text = f"[{message['type']} message]"
    return save_message(db, "whatsapp", phone, names.get(phone, phone), text, image)


def save_chat_event(
    db: Session, platform: str, channel, event: dict
) -> tuple[int, int] | None:
    message = event.get("message")
    # Skip read receipts, the shop's own messages, deleted messages and repeats.
    if not message or message.get("is_echo") or message.get("is_deleted"):
        return
    user_id = event["sender"]["id"]
    if not is_new(db, message["mid"]):
        return
    text = message.get("text")
    attachments = message.get("attachments") or []
    image = None
    for attachment in attachments:
        if attachment.get("type") == "image":
            image = channel_image_reference(platform, (attachment.get("payload") or {}).get("url"))
            if image:
                break
    if not image and any(a.get("type") == "image" for a in attachments):
        text = "[image message]"
    if not text:
        text = "[image message]" if image else f"[{(attachments or [{}])[0].get('type', 'unsupported')} message]"
    known = (
        db.query(CustomerIdentity).filter_by(platform=platform, platform_user_id=user_id).first()
    )
    name = known.username or "" if known else channel.get_name(user_id)
    return save_message(db, platform, user_id, name, text, image)


def is_new(db: Session, event_id: str) -> bool:
    """True the first time we see this message or comment ID, which is then remembered."""
    if len(event_id) > 200:  # the column's size
        event_id = hashlib.sha256(event_id.encode()).hexdigest()
    if db.get(ProcessedWebhook, event_id):
        return False
    db.add(ProcessedWebhook(message_id=event_id))
    return True


def save_message(
    db: Session,
    platform: str,
    user_id: str,
    name: str,
    text: str,
    image: ImageReference | None = None,
) -> tuple[int, int]:
    """Add a message to the customer's open chat, or start a new one.

    Returns the chat's ID and the message's ID.
    """
    customer = get_or_create_from_channel(db, platform, user_id, name[:100])
    db.flush()
    conversation = (
        db.query(Conversation)
        .filter_by(customer_id=customer.id, platform=platform)
        .filter(Conversation.status != "closed")
        # Never a comment: the answer to a private message would be posted publicly.
        .filter(~Conversation.comment_thread.has())
        .order_by(Conversation.id.desc())
        .with_for_update()
        .first()
    )
    conversation = conversation or new_conversation(db, customer, platform, text)
    row = add_message(db, conversation, text)
    if image:
        db.add(AIMessageImage(message_id=row.id, platform=image.platform, reference=image.reference))
    elif is_reset_command(text) and not conversation.ai_paused:
        reset_context(db, conversation)
    return conversation.id, row.id


def new_conversation(db: Session, customer: Customer, platform: str, text: str) -> Conversation:
    conversation = Conversation(customer=customer, title=text[:60], platform=platform)
    db.add(conversation)
    return conversation


def add_message(db: Session, conversation: Conversation, text: str) -> Message:
    conversation.last_message_at = utc_now()
    row = Message(sender="customer", text=text)
    conversation.messages.append(row)
    db.flush()
    return row


# ---------- Comments on posts ----------


def save_comment_event(db: Session, platform: str, own_id: str | None, change: dict) -> None:
    """Save a new comment. Edits, deletions, likes and our own comments are ignored."""
    value = change.get("value", {})
    if platform == "facebook":
        if change.get("field") != "feed" or value.get("item") != "comment":
            return
        if value.get("verb") != "add":
            return
        comment_id, text, post_id = value["comment_id"], value.get("message"), value.get("post_id")
    else:
        if change.get("field") != "comments":
            return
        # Meta's docs show both names for the comment's ID.
        comment_id = value.get("comment_id") or value["id"]
        text, post_id = value.get("text"), value.get("media", {}).get("id")

    author = value.get("from") or {}
    if own_id and author.get("id") == own_id:
        return
    if not is_new(db, comment_id):
        return
    # Meta may leave the author out. Then each comment gets its own unnamed customer.
    user_id = author.get("id") or f"comment:{comment_id}"
    name = author.get("name") or author.get("username") or f"{platform.capitalize()} user"
    text = text or "[comment without text]"

    customer = get_or_create_from_channel(db, platform, user_id, name[:100])
    db.flush()
    # The customer answering under their own comment continues the same conversation. Someone
    # else answering there gets their own, so nobody's words appear under another name.
    conversation = (
        db.query(Conversation)
        .join(CommentThread)
        .filter(
            CommentThread.platform == platform,
            CommentThread.comment_id == value.get("parent_id"),
            Conversation.customer_id == customer.id,
        )
        .first()
    )
    if conversation is None:
        conversation = new_conversation(db, customer, platform, text)
        conversation.comment_thread = CommentThread(
            platform=platform, comment_id=comment_id, post_id=post_id
        )
    elif conversation.status == "closed":
        conversation.status = "open"
    add_message(db, conversation, text)
