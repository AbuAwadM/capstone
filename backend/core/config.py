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
