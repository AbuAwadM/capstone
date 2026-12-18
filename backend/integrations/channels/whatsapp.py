"""WhatsApp Cloud API: check Meta's signature and send text messages."""

import hashlib
import hmac

import httpx
from core.config import settings


def signature_is_valid(raw_body: bytes, header: str, app_secret: str) -> bool:
    if not app_secret:
        return False
    expected = hmac.new(app_secret.encode(), raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(f"sha256={expected}".encode(), header.encode())


def send_text(to: str, text: str) -> None:
    response = httpx.post(
        f"https://graph.facebook.com/v23.0/{settings.WHATSAPP_PHONE_NUMBER_ID}/messages",
        headers={"Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}"},
        json={
            "messaging_product": "whatsapp",
            "to": to,
            "type": "text",
            "text": {"body": text},
        },
        timeout=15,
    )
    response.raise_for_status()
