from datetime import UTC, datetime

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Parent class of every database model. Alembic reads Base.metadata."""


def utc_now() -> datetime:
    """Default for timestamp columns. Times are always stored in UTC."""
    return datetime.now(UTC)
