from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    API_PREFIX: str = "/api"
    DEBUG: bool = False

    DATABASE_URL: str

    # Comma-separated in the environment, e.g. "https://a.app,http://localhost:5173".
    # NoDecode stops pydantic-settings from trying to read it as JSON first.
    ALLOWED_ORIGINS: Annotated[list[str], NoDecode]

    # Signs login tokens. Must be a long random value in production;
    # changing it logs everyone out.
    SECRET_KEY: str = Field(min_length=32)
    ACCESS_TOKEN_MINUTES: int = 12 * 60

    # ---------- Channels ----------
    # A channel is on when its credentials are set. Leave them empty to turn it off.
    TELEGRAM_BOT_TOKEN: str = ""
    # Telegram sends it back in a header on every webhook call, which proves the
    # request came from Telegram. Set it when registering the webhook.
    TELEGRAM_WEBHOOK_SECRET: str = ""

    @field_validator("ALLOWED_ORIGINS", mode="before")
    @classmethod
    def parse_allowed_origins(cls, v: str | list[str]) -> list[str]:
        """Split the comma-separated ALLOWED_ORIGINS into a list, ignoring spaces."""
        if isinstance(v, list):
            return v
        return [origin.strip() for origin in v.split(",") if origin.strip()]


settings = Settings()
