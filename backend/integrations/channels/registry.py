"""Which channels are connected.

A channel is connected when its credentials are set in the environment
(see core/config.py). The webhook route and the reply sender look adapters up
here by platform name, so they never import a platform's module directly.
"""

from functools import cache

from core.config import settings

from integrations.channels.base import ChannelAdapter
from integrations.channels.telegram import TelegramAdapter


@cache
def _configured_adapters() -> dict[str, ChannelAdapter]:
    adapters: list[ChannelAdapter] = []
    if settings.TELEGRAM_BOT_TOKEN:
        adapters.append(
            TelegramAdapter(
                bot_token=settings.TELEGRAM_BOT_TOKEN,
                webhook_secret=settings.TELEGRAM_WEBHOOK_SECRET,
            )
        )
    # Add new channels here, e.g. WhatsApp when its credentials are set.
    return {adapter.platform: adapter for adapter in adapters}


# Adapters set by register_adapter (tests, or a channel configured at runtime).
_overrides: dict[str, ChannelAdapter | None] = {}


def get_adapter(platform: str) -> ChannelAdapter | None:
    """The connected adapter for this platform, or None if it isn't connected."""
    if platform in _overrides:
        return _overrides[platform]
    return _configured_adapters().get(platform)


def register_adapter(platform: str, adapter: ChannelAdapter | None) -> None:
    """Use this adapter for the platform (None = not connected)."""
    _overrides[platform] = adapter


def reset_adapters() -> None:
    """Forget registered adapters and read the settings again."""
    _overrides.clear()
    _configured_adapters.cache_clear()
