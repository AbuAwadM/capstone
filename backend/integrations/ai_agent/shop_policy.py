"""Store policies configured by the business, never supplied by a model."""

import os
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

PAYMENT_REPLY = (
    "Payment is cash on delivery only. No online payment or payment link is required."
)


def currency() -> str:
    value = os.getenv("OMNISHOP_CURRENCY", "").strip().upper()
    if value and (len(value) != 3 or not value.isascii() or not value.isalpha()):
        raise ValueError("OMNISHOP_CURRENCY must be a three-letter currency code.")
    return value


def amount(value: int) -> str:
    code = currency()
    return f"{value} {code}" if code else str(value)


def delivery_date():
    """Leave date unset unless the shop has configured a verified SLA."""
    raw = os.getenv("OMNISHOP_DELIVERY_DAYS", "").strip()
    if not raw:
        return None
    days = int(raw)
    if not 0 <= days <= 365:
        raise ValueError("OMNISHOP_DELIVERY_DAYS must be between 0 and 365.")
    return datetime.now(ZoneInfo("Asia/Amman")).date() + timedelta(days=days)
