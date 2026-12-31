"""Request and response schemas for the OmniShop AI API."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from modules.conversations.schemas import AIMode

from .guardrails import MAX_MESSAGE_LENGTH
from .vision import MAX_IMAGE_BASE64


class HistoryMessage(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)


class ImageInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    mime_type: Literal["image/jpeg", "image/png", "image/webp"]
    data: str = Field(min_length=1, max_length=MAX_IMAGE_BASE64, repr=False)


class AIRequest(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
    )

    message: str = Field(default="", max_length=MAX_MESSAGE_LENGTH)
    image: ImageInput | None = None

    history: list[HistoryMessage] = Field(default_factory=list, max_length=10)

    @model_validator(mode="after")
    def requires_input(self):
        if not self.message.strip() and self.image is None:
            raise ValueError("A text message or image is required.")
        return self


class GenerateResponseRequest(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        strict=True,
    )

    message_id: int = Field(gt=0)


class AIModeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ai_mode: AIMode


class AIPauseRequest(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
        strict=True,
    )

    ai_paused: bool


class AIResponse(BaseModel):
    reply: str | None

    action: Literal[
        "reply",
        "warn_customer",
        "pause_ai",
        "reject_request",
        "ai_unavailable",
        "runtime_error",
        "reset_chat",
    ]

    ai_mode: AIMode | None = None

    abuse_count: int = Field(ge=0)

    pause_requested: bool

    requires_review: bool


class AIConversationState(BaseModel):
    conversation_id: int

    ai_mode: AIMode

    ai_paused: bool


class AIResetResponse(BaseModel):
    conversation_id: int
    reset_through_message_id: int = Field(ge=0)
