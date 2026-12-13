from datetime import datetime
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, EmailStr, StringConstraints, model_validator

from modules.products.schemas import ORMModel, UTCDateTime

# Same values as the frontend's AgentRole and HumanAgentStatus (types/agent.ts).
# admin: manages agents, products and settings. agent: works in the Agent Console.
AgentRole = Literal["admin", "agent"]
# invited: hasn't accepted the invite yet. deactivated: can't log in, history keeps their name.
HumanAgentStatus = Literal["invited", "active", "deactivated"]

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
# The email is the login, so it's compared and stored in lowercase.
Email = Annotated[EmailStr, AfterValidator(lambda email: email.lower())]


class HumanAgentOut(ORMModel):
    """One human agent on the Agents page. The password and invite token are never sent."""

    id: int
    name: str
    email: str
    role: AgentRole
    status: HumanAgentStatus
    profile_picture_url: str | None
    last_active_at: UTCDateTime | None
    created_at: UTCDateTime


class HumanAgentInvite(BaseModel):
    """Body of POST /api/human-agents ("Send invite")."""

    name: Name
    email: Email
    role: AgentRole = "agent"


class InviteLinkOut(BaseModel):
    """Returned once, when an invite is created or renewed.

    There's no email service, so the admin copies the link and sends it themselves.
    The frontend builds the link from the token (e.g. /accept-invite?token=...).
    Only a hash is stored, so the token can't be shown again later.
    """

    agent: HumanAgentOut
    invite_token: str
    invite_expires_at: datetime


class HumanAgentUpdate(BaseModel):
    """Changes from the agent side panel. Leave a field out to keep it.

    The status can only move between active and deactivated: an invited agent
    becomes active by accepting the invite.
    """

    name: Name | None = None
    email: Email | None = None
    role: AgentRole | None = None
    status: Literal["active", "deactivated"] | None = None

    @model_validator(mode="after")
    def fields_not_null(self) -> "HumanAgentUpdate":
        cleared = [f for f in self.model_fields_set if getattr(self, f) is None]
        if cleared:
            raise ValueError(f"These fields can't be empty: {', '.join(sorted(cleared))}")
        return self
