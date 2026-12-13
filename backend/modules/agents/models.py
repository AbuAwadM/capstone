from datetime import UTC, datetime

from db.database import Base
from sqlalchemy import Column, DateTime, Integer, String


def utc_now() -> datetime:
    return datetime.now(UTC)


class HumanAgent(Base):
    """A person who logs in and works in the dashboard.

    Kept apart from Customer on purpose: customers never log in and are known by
    their channel accounts, while human agents are staff with an email and password.
    AI agents will get their own table next to this one.
    """

    __tablename__ = "human_agents"

    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)
    # Their login. Always stored lowercase, so "Rana@x.com" and "rana@x.com" are one account.
    email = Column(String(254), nullable=False, unique=True)
    # The allowed values are listed in schemas.py.
    role = Column(String(20), nullable=False, default="agent")
    # invited → active (on accepting the invite) ⇄ deactivated.
    status = Column(String(20), nullable=False, default="invited")
    profile_picture_url = Column(String(500), nullable=True)

    # Argon2 hash. Empty until they accept their invite and choose a password.
    password_hash = Column(String(255), nullable=True)
    # SHA-256 of the token in their invite link, and when the link stops working.
    # Both are cleared once the invite is accepted.
    invite_token_hash = Column(String(64), nullable=True, unique=True)
    invite_expires_at = Column(DateTime(timezone=True), nullable=True)

    # Null until their first login.
    last_active_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)
