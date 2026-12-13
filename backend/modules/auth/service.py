"""Logging in and accepting invites."""

from datetime import UTC, datetime

from core.security import hash_invite_token, hash_password, verify_password
from fastapi import HTTPException
from sqlalchemy.orm import Session

from modules.agents.models import HumanAgent


def authenticate(db: Session, email: str, password: str) -> HumanAgent | None:
    """The human agent with this email and password, if they're allowed to log in.

    Returns None for a wrong email, a wrong password, a pending invite or a
    deactivated account alike, so the error doesn't reveal which emails exist.
    """
    agent = db.query(HumanAgent).filter(HumanAgent.email == email).one_or_none()
    password_ok = verify_password(password, agent.password_hash if agent else None)
    if agent is None or not password_ok or agent.status != "active":
        return None
    agent.last_active_at = datetime.now(UTC)
    db.commit()
    return agent


def accept_invite(db: Session, token: str, password: str) -> HumanAgent:
    """Set the password of the human agent this invite belongs to and make them active."""
    agent = (
        db.query(HumanAgent)
        .filter(HumanAgent.invite_token_hash == hash_invite_token(token))
        .with_for_update()
        .one_or_none()
    )
    if (
        agent is None
        or agent.status != "invited"
        or agent.invite_expires_at is None
        or agent.invite_expires_at < datetime.now(UTC)
    ):
        raise HTTPException(
            status_code=400,
            detail="This invite link is invalid or has expired. Ask an admin for a new one",
        )
    agent.password_hash = hash_password(password)
    agent.status = "active"
    # The link works only once.
    agent.invite_token_hash = None
    agent.invite_expires_at = None
    agent.last_active_at = datetime.now(UTC)
    db.commit()
    db.refresh(agent)
    return agent
