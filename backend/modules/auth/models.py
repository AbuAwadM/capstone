from db.base import Base, utc_now
from sqlalchemy import Boolean, Column, DateTime, Integer, String


class User(Base):
    """A human agent who logs in to the dashboard.

    role is "admin" (manages agents, products and settings) or "agent"
    (works in the Agent Console). The allowed values are in schemas.py.
    """

    __tablename__ = "users"

    id = Column(Integer, primary_key=True)
    # Stored lowercase, so logging in isn't case-sensitive.
    email = Column(String(254), nullable=False, unique=True)
    name = Column(String(100), nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="agent")
    # Deactivated users can't log in, but their past replies keep their name.
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
