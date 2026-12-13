"""Human agent rules.

- The email is the login, so no two human agents share one (409).
- The shop always keeps at least one active admin, or nobody could manage agents.
- Nobody can deactivate themselves (that would lock them out mid-session).
- People who have logged in are deactivated, never deleted, so their history keeps
  their name. Only an invite that hasn't been accepted can be deleted (cancelled).
"""

from datetime import UTC, datetime, timedelta

from core.config import settings
from core.security import new_invite_token
from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from modules.agents.models import HumanAgent
from modules.agents.schemas import HumanAgentInvite, HumanAgentUpdate, InviteLinkOut

EMAIL_TAKEN = "Another agent already uses this email"


def list_human_agents(db: Session) -> list[HumanAgent]:
    return db.query(HumanAgent).order_by(HumanAgent.created_at, HumanAgent.id).all()


def get_human_agent_or_404(db: Session, agent_id: int) -> HumanAgent:
    agent = db.get(HumanAgent, agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent not found")
    return agent


def _set_new_invite(agent: HumanAgent) -> str:
    """Give the agent a fresh invite link (the old one stops working). Returns the token."""
    token, token_hash = new_invite_token()
    agent.invite_token_hash = token_hash
    agent.invite_expires_at = datetime.now(UTC) + timedelta(days=settings.INVITE_DAYS)
    return token


def _invite_link(agent: HumanAgent, token: str) -> InviteLinkOut:
    return InviteLinkOut.model_validate(
        {"agent": agent, "invite_token": token, "invite_expires_at": agent.invite_expires_at},
        from_attributes=True,
    )


def _email_taken(db: Session, email: str, except_id: int | None = None) -> bool:
    query = db.query(HumanAgent.id).filter(HumanAgent.email == email)
    if except_id is not None:
        query = query.filter(HumanAgent.id != except_id)
    return db.query(query.exists()).scalar()


def _commit_or_409(db: Session) -> None:
    """Commit; a unique-email clash from a request that slipped in at the same time is a 409."""
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=EMAIL_TAKEN) from None


def invite_human_agent(db: Session, agent_in: HumanAgentInvite) -> InviteLinkOut:
    if _email_taken(db, agent_in.email):
        raise HTTPException(status_code=409, detail=EMAIL_TAKEN)
    agent = HumanAgent(**agent_in.model_dump(), status="invited")
    token = _set_new_invite(agent)
    db.add(agent)
    _commit_or_409(db)
    db.refresh(agent)
    return _invite_link(agent, token)


def renew_invite(db: Session, agent_id: int) -> InviteLinkOut:
    agent = get_human_agent_or_404(db, agent_id)
    if agent.status != "invited":
        raise HTTPException(status_code=409, detail="This agent has already accepted their invite")
    token = _set_new_invite(agent)
    db.commit()
    db.refresh(agent)
    return _invite_link(agent, token)


def _other_active_admins_exist(db: Session, agent_id: int) -> bool:
    """Locks the active admins, so two admins can't demote each other at the same moment."""
    admins = (
        db.query(HumanAgent)
        .filter(HumanAgent.role == "admin", HumanAgent.status == "active")
        .with_for_update()
        .all()
    )
    return any(admin.id != agent_id for admin in admins)


def update_human_agent(
    db: Session, agent_id: int, agent_in: HumanAgentUpdate, actor: HumanAgent
) -> HumanAgent:
    agent = get_human_agent_or_404(db, agent_id)
    changes = agent_in.model_dump(exclude_unset=True)

    new_status = changes.get("status", agent.status)
    new_role = changes.get("role", agent.role)

    if "status" in changes and changes["status"] != agent.status:
        if agent.status == "invited":
            raise HTTPException(
                status_code=409,
                detail="An invited agent becomes active by accepting their invite",
            )
        if agent.id == actor.id and new_status == "deactivated":
            raise HTTPException(status_code=409, detail="You can't deactivate yourself")

    # Losing an active admin: demoted, or deactivated.
    was_active_admin = agent.role == "admin" and agent.status == "active"
    stays_active_admin = new_role == "admin" and new_status == "active"
    if was_active_admin and not stays_active_admin and not _other_active_admins_exist(db, agent.id):
        raise HTTPException(
            status_code=409,
            detail="This is the only active admin. Make another agent an admin first",
        )

    if "email" in changes and _email_taken(db, changes["email"], except_id=agent.id):
        raise HTTPException(status_code=409, detail=EMAIL_TAKEN)

    for field, value in changes.items():
        setattr(agent, field, value)
    _commit_or_409(db)
    db.refresh(agent)
    return agent


def cancel_invite(db: Session, agent_id: int) -> None:
    agent = get_human_agent_or_404(db, agent_id)
    if agent.status != "invited":
        raise HTTPException(
            status_code=409,
            detail="Only a pending invite can be removed; deactivate this agent instead",
        )
    db.delete(agent)
    db.commit()
