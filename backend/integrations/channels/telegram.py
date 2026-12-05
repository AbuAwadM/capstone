"""Telegram channel: a bot made with @BotFather, using the Bot API over webhooks.

Only private chats are handled: a customer messaging the shop's bot. In a
private chat the chat ID equals the user's ID, so it serves as both the
customer's identity and the address replies go to.

Register the webhook once per bot (and again if the backend URL changes),
from backend/ with TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET set:

    uv run python -m integrations.channels.telegram set-webhook https://omnishop-api.onrender.com
    uv run python -m integrations.channels.telegram info
"""

import hmac
import json
import sys
from collections.abc import Mapping
from datetime import UTC, datetime

import httpx

from integrations.channels.base import ChannelAdapter, ChannelError, InboundMessage

API_BASE = "https://api.telegram.org"
SECRET_HEADER = "x-telegram-bot-api-secret-token"
# Telegram's limit is 4096 characters (counted in UTF-16); stay under it so
# emoji, which count twice, never push a chunk over.
MAX_MESSAGE_LENGTH = 4000

# What the inbox shows for messages that have no text. The agent can open
# Telegram for the actual media until attachments are supported.
_PLACEHOLDERS = {
    "photo": "[Photo]",
    "video": "[Video]",
    "video_note": "[Video message]",
    "voice": "[Voice message]",
    "audio": "[Audio]",
    "document": "[File]",
    "location": "[Location]",
    "contact": "[Contact]",
    "poll": "[Poll]",
}


def split_text(text: str, limit: int = MAX_MESSAGE_LENGTH) -> list[str]:
    """Split a long reply into chunks Telegram accepts, preferring line breaks."""
    chunks: list[str] = []
    while len(text) > limit:
        cut = text.rfind("\n", 0, limit)
        if cut <= 0:
            cut = limit
        chunks.append(text[:cut])
        text = text[cut:].lstrip("\n")
    if text:
        chunks.append(text)
    return chunks


class TelegramAdapter(ChannelAdapter):
    platform = "telegram"
    label = "Telegram"

    def __init__(
        self,
        bot_token: str,
        webhook_secret: str,
        client: httpx.Client | None = None,
    ):
        self._bot_token = bot_token
        self._webhook_secret = webhook_secret
        # Tests pass a client with a mock transport instead of the real API.
        self._client = client or httpx.Client(timeout=10)

    # ---------- Inbound ----------

    def verify_request(self, headers: Mapping[str, str], body: bytes) -> bool:
        # Without a secret anyone could post fake updates, so none are accepted.
        if not self._webhook_secret:
            return False
        received = headers.get(SECRET_HEADER, "")
        return hmac.compare_digest(received.encode(), self._webhook_secret.encode())

    def parse_webhook(self, body: bytes) -> list[InboundMessage]:
        try:
            update = json.loads(body)
        except ValueError:
            return []
        message = update.get("message") if isinstance(update, dict) else None
        if not isinstance(message, dict):
            return []  # edits, button presses, membership changes ...

        chat = message.get("chat") or {}
        sender = message.get("from") or {}
        if chat.get("type") != "private" or sender.get("is_bot"):
            return []

        chat_id = str(chat["id"])
        display_name = " ".join(
            part for part in (sender.get("first_name"), sender.get("last_name")) if part
        )
        return [
            InboundMessage(
                platform=self.platform,
                platform_user_id=chat_id,
                external_id=f"{self.platform}:{chat_id}:{message['message_id']}",
                text=self._message_text(message),
                sent_at=datetime.fromtimestamp(message["date"], UTC),
                display_name=display_name or sender.get("username") or "Telegram user",
                username=sender.get("username"),
            )
        ]

    @staticmethod
    def _message_text(message: dict) -> str:
        if message.get("text"):
            return message["text"]
        if message.get("sticker"):
            return message["sticker"].get("emoji") or "[Sticker]"
        for key, placeholder in _PLACEHOLDERS.items():
            if key in message:
                caption = message.get("caption")
                return f"{placeholder} {caption}" if caption else placeholder
        return "[Unsupported message]"

    # ---------- Outbound ----------

    def send_text(self, platform_user_id: str, text: str) -> str:
        message_id = None
        for chunk in split_text(text):
            result = self._call("sendMessage", {"chat_id": platform_user_id, "text": chunk})
            message_id = result["message_id"]
        return f"{self.platform}:{platform_user_id}:{message_id}"

    def _call(self, method: str, payload: dict) -> dict:
        """Call a Bot API method. Errors never include the URL, which holds the token."""
        try:
            response = self._client.post(
                f"{API_BASE}/bot{self._bot_token}/{method}", json=payload
            )
            data = response.json()
        except (httpx.HTTPError, ValueError):
            raise ChannelError("Couldn't reach Telegram. Try again.") from None
        if not data.get("ok"):
            description = data.get("description") or f"error {response.status_code}"
            raise ChannelError(f"Telegram: {description}")
        return data["result"]

    # ---------- Setup ----------

    def set_webhook(self, url: str) -> None:
        self._call(
            "setWebhook",
            {
                "url": url,
                "secret_token": self._webhook_secret,
                "allowed_updates": ["message"],
            },
        )

    def webhook_info(self) -> dict:
        return self._call("getWebhookInfo", {})


def _main(argv: list[str]) -> int:
    from core.config import settings

    if not settings.TELEGRAM_BOT_TOKEN or not settings.TELEGRAM_WEBHOOK_SECRET:
        print("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET first.")
        return 1
    adapter = TelegramAdapter(settings.TELEGRAM_BOT_TOKEN, settings.TELEGRAM_WEBHOOK_SECRET)

    try:
        if len(argv) == 2 and argv[0] == "set-webhook":
            url = f"{argv[1].rstrip('/')}{settings.API_PREFIX}/webhooks/telegram"
            adapter.set_webhook(url)
            print(f"Telegram now sends this bot's messages to {url}")
            return 0
        if argv == ["info"]:
            print(json.dumps(adapter.webhook_info(), indent=2))
            return 0
    except ChannelError as error:
        print(error)
        return 1

    print(__doc__)
    return 1


if __name__ == "__main__":
    sys.exit(_main(sys.argv[1:]))
