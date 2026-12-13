from typing import Annotated

from pydantic import BaseModel, StringConstraints

from modules.agents.schemas import Email, HumanAgentOut
from modules.auth.dependencies import Permission

# Long enough to resist guessing; the upper limit stops huge inputs to the hasher.
NewPassword = Annotated[str, StringConstraints(min_length=8, max_length=128)]


class LoginIn(BaseModel):
    """Body of POST /api/auth/login."""

    email: Email
    # No length rules here: a login only checks the password, it doesn't set one.
    password: Annotated[str, StringConstraints(max_length=128)]


class AcceptInviteIn(BaseModel):
    """Body of POST /api/auth/accept-invite: the token from the link and a new password."""

    token: Annotated[str, StringConstraints(min_length=1, max_length=200)]
    password: NewPassword


class MeOut(HumanAgentOut):
    """The logged-in human agent, with what they're allowed to do, so the frontend
    can hide pages and buttons they can't use."""

    permissions: list[Permission]
