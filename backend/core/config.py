import os

from pydantic import field_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    API_PREFIX: str = "/api"
    DEBUG: bool = False

    DATABASE_URL: str

    ALLOWED_ORIGINS: str

    # Signs the login cookies. Required, with no default, so the app never runs with a
    # known key. Generate one with:  python -c "import secrets; print(secrets.token_urlsafe(32))"
    SECRET_KEY: str
    # How long a login lasts before the human agent has to log in again.
    ACCESS_TOKEN_HOURS: int = 12
    # Sent only over HTTPS. Turn it off for local http:// development.
    COOKIE_SECURE: bool = True
    # How long an invite link works.
    INVITE_DAYS: int = 7

    # WhatsApp Cloud API. Empty = not connected.
    WHATSAPP_ACCESS_TOKEN: str = ""
    WHATSAPP_APP_SECRET: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WHATSAPP_VERIFY_TOKEN: str = ""
    # Messenger, Instagram and Facebook comments: one Meta app, separate from WhatsApp's.
    META_APP_SECRET: str = ""
    META_VERIFY_TOKEN: str = ""
    FACEBOOK_PAGE_ACCESS_TOKEN: str = ""

    # The AI agent. Empty key = AI replies answer 503. Hermes reads these from the
    # process environment, so they are copied there below.
    OPENROUTER_API_KEY: str = ""
    HERMES_HOME: str = ""
    OMNISHOP_MODEL: str = ""
    OMNISHOP_VISION_MODEL: str = ""

    @field_validator("SECRET_KEY")
    def secret_key_long_enough(cls, v: str) -> str:
        if len(v) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters")
        return v

    @field_validator("ALLOWED_ORIGINS")
    def parse_allowed_origins(cls, v: str) -> list[str]:
        """Parse the ALLOWED_ORIGINS environment variable into a list of origins."""
        return v.split(",") if v else []

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        case_sensitive = True


settings = Settings()

# .env values only reach `settings`; the agent reads os.environ. A real env var wins.
for _name in (
    "OPENROUTER_API_KEY",
    "HERMES_HOME",
    "OMNISHOP_MODEL",
    "OMNISHOP_VISION_MODEL",
):
    if getattr(settings, _name):
        os.environ.setdefault(_name, getattr(settings, _name))
