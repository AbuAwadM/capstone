from typing import Annotated

from db.database import get_db
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from modules.agents import service
from modules.agents.schemas import HumanAgentInvite, HumanAgentOut, HumanAgentUpdate, InviteLinkOut
from modules.auth.dependencies import ADMIN_ONLY, CurrentAdmin

DbSession = Annotated[Session, Depends(get_db)]

# Managing agents is for admins only, whatever the Agent role's permissions say.
router = APIRouter(
    prefix="/human-agents",
    tags=["human agents"],
    dependencies=[ADMIN_ONLY],
)


@router.get("", response_model=list[HumanAgentOut])
def list_human_agents(db: DbSession):
    """Every human agent, oldest first."""
    return service.list_human_agents(db)


@router.get("/{agent_id}", response_model=HumanAgentOut)
def get_human_agent(agent_id: int, db: DbSession):
    return service.get_human_agent_or_404(db, agent_id)


@router.post("", response_model=InviteLinkOut, status_code=201)
def invite_human_agent(agent_in: HumanAgentInvite, db: DbSession):
    """Invite someone. Returns their invite token once: the admin sends them the link."""
    return service.invite_human_agent(db, agent_in)


@router.post("/{agent_id}/invite-link", response_model=InviteLinkOut)
def renew_invite(agent_id: int, db: DbSession):
    """A new invite link for someone who hasn't accepted yet. The old link stops working."""
    return service.renew_invite(db, agent_id)


@router.patch("/{agent_id}", response_model=HumanAgentOut)
def update_human_agent(agent_id: int, agent_in: HumanAgentUpdate, db: DbSession, admin: CurrentAdmin):
    """Change the name, email or role, or deactivate / reactivate. Fields left out stay as they are."""
    return service.update_human_agent(db, agent_id, agent_in, actor=admin)


@router.delete("/{agent_id}", status_code=204)
def cancel_invite(agent_id: int, db: DbSession) -> None:
    """Cancel an invite that hasn't been accepted. Agents who have logged in are deactivated instead."""
    service.cancel_invite(db, agent_id)
