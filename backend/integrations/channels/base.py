"""What every messaging channel (Telegram, WhatsApp, web chat, ...) provides.

The rest of the app never talks to a platform directly. A channel adapter
translates in both directions:

- Inbound: the platform's webhook request  ->  InboundMessage objects.
- Outbound: a reply's text and the customer's platform ID  ->  the platform's API.

Adding a platform means writing one adapter and registering it in
integrations/channels/registry.py. Conversations, the Agent Console and a
future AI agent work with every adapter the same way.
"""

from abc import ABC, abstractmethod
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class InboundMessage:
    """One customer message, in the same shape whatever platform it came from."""

    platform: str
    # Who sent it on that platform; stored as CustomerIdentity.platform_user_id
    # and used as the address for replies.
    platform_user_id: str
    # The platform's ID for this message, unique within the platform.
    # Used to store a message only once when a webhook is delivered again.
    external_id: str
    text: str
    sent_at: datetime
    display_name: str
    username: str | None = None


class ChannelError(Exception):
    """A platform refused or couldn't be reached. The message says why, for the agent."""


class ChannelAdapter(ABC):
    #: Matches the Platform values in modules/conversations/schemas.py.
    platform: str
    #: Shown to agents, e.g. in "Telegram isn't connected".
    label: str

    @abstractmethod
    def verify_request(self, headers: Mapping[str, str], body: bytes) -> bool:
        """True if a webhook request really comes from the platform.

        Gets the raw body because some platforms (Meta) sign it.
        """

    @abstractmethod
    def parse_webhook(self, body: bytes) -> list[InboundMessage]:
        """The customer messages in a webhook request.

        Returns an empty list for events that aren't customer messages
        (edits, read receipts, group chats ...), which are acknowledged and ignored.
        """

    @abstractmethod
    def send_text(self, platform_user_id: str, text: str) -> str:
        """Send a text reply and return its external_id. Raises ChannelError on failure."""
