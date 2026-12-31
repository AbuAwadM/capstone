from typing import Annotated

from core.config import settings
from core.security import COOKIE_NAME, create_access_token
from db.database import get_db
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from modules.agents.models import HumanAgent
from modules.auth import login_limit, service
from modules.auth.dependencies import CurrentAgent, permissions_for
from modules.auth.schemas import AcceptInviteIn, LoginIn, MeOut

DbSession = Annotated[Session, Depends(get_db)]

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_session_cookie(response: Response, agent: HumanAgent) -> None:
    """Log the human agent in: the browser sends this cookie with every /api request.

    httpOnly: page scripts can't read it. SameSite=Lax: other sites can't send
    POST/PATCH/DELETE requests with it. The frontend reaches the API on its own
    address (Vite and Vercel proxy /api), so the browser treats it as same-site.
    """
    response.set_cookie(
        key=COOKIE_NAME,
        value=create_access_token(agent.id),
        max_age=settings.ACCESS_TOKEN_HOURS * 3600,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


def _me(agent: HumanAgent) -> MeOut:
    """The agent's fields plus their permissions, which aren't a column."""
    fields = {name: getattr(agent, name) for name in MeOut.model_fields if name != "permissions"}
    return MeOut.model_validate({**fields, "permissions": permissions_for(agent)})


@router.post("/login", response_model=MeOut)
def login(body: LoginIn, response: Response, db: DbSession):
    """Log in with email and password. Sets the session cookie."""
    login_limit.check(body.email)
    agent = service.authenticate(db, body.email, body.password)
    if agent is None:
        login_limit.record_failure(body.email)
        raise HTTPException(status_code=401, detail="Invalid email or password")
    login_limit.clear(body.email)
    _set_session_cookie(response, agent)
    return _me(agent)


@router.post("/logout", status_code=204)
def logout(response: Response) -> None:
    """Log out by removing the session cookie."""
    response.delete_cookie(
        key=COOKIE_NAME,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


@router.get("/me", response_model=MeOut)
def me(agent: CurrentAgent):
    """The logged-in human agent and their permissions. 401 if nobody is logged in."""
    return _me(agent)


@router.post("/accept-invite", response_model=MeOut)
def accept_invite(body: AcceptInviteIn, response: Response, db: DbSession):
    """Choose a password from an invite link. Activates the account and logs in."""
    agent = service.accept_invite(db, body.token, body.password)
    _set_session_cookie(response, agent)
    return _me(agent)
