"""Private image references from signed channel messages (no image URLs in API responses)."""
import re

from sqlalchemy import Column, ForeignKey, Integer, String, Text

from db.database import Base
from .vision import ImageReference, trusted_media_url


class AIMessageImage(Base):
    __tablename__ = "ai_message_images"

    message_id = Column(Integer, ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True)
    platform = Column(String(20), nullable=False)
    reference = Column(Text, nullable=False)


def channel_image_reference(platform: str, reference: str | None) -> ImageReference | None:
    if not isinstance(reference, str) or len(reference) > 4096:
        return None
    if platform == "whatsapp" and re.fullmatch(r"[0-9]{1,100}", reference):
        return ImageReference(platform, reference)
    if platform in {"facebook", "instagram"} and trusted_media_url(reference):
        return ImageReference(platform, reference)
    return None
