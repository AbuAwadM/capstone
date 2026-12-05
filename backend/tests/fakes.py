from collections.abc import Mapping
from datetime import UTC, datetime

from integrations.channels.base import ChannelAdapter, ChannelError, InboundMessage


class FakeAdapter(ChannelAdapter):
    """A channel that records replies instead of calling a platform."""

    label = "Fake"

    def __init__(self, platform="telegram", fail_with: str | None = None):
        self.platform = platform
        self.fail_with = fail_with
        self.sent: list[tuple[str, str]] = []

    def verify_request(self, headers: Mapping[str, str], body: bytes) -> bool:
        return headers.get("x-fake-secret") == "ok"

    def parse_webhook(self, body: bytes) -> list[InboundMessage]:
        return [
            InboundMessage(
                platform=self.platform,
                platform_user_id="555",
                external_id=f"fake:{body.decode()}",
                text="Hello from a new platform",
                sent_at=datetime.now(UTC),
                display_name="New Customer",
            )
        ]

    def send_text(self, platform_user_id: str, text: str) -> str:
        if self.fail_with:
            raise ChannelError(self.fail_with)
        self.sent.append((platform_user_id, text))
        return f"{self.platform}:{platform_user_id}:{len(self.sent)}"
