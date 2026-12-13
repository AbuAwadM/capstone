"""Who is making the request, and what they may do.

Use these on routes:
    agent: CurrentAgent                      any logged-in human agent
    agent: CurrentAdmin                      admins only
    dependencies=[allow("viewOrders")]       admins, or agents with that switch on
    APIRouter(dependencies=[LOGGED_IN])      every route of a router needs a login

Every router except /auth and /health needs a login. A route listed in neither
place is open to anyone, so tests/modules/test_access.py checks every route.

The human agent is loaded from the database on every request, so deactivating
someone or changing their role takes effect straight away, not when their login expires.
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal, get_args

from core.security import COOKIE_NAME, read_access_token
from db.database import get_db
from fastapi import Depends, HTTPException
from fastapi.security import APIKeyCookie
from sqlalchemy.orm import Session

from modules.agents.models import HumanAgent

# Same keys as the frontend's AgentPermission (types/settings.ts). Admins have every
# permission; for the Agent role, each one is a switch in Settings → Permissions.
Permission = Literal[
    "switchAiMode",
    "viewDashboard",
    "viewOrders",
    "manageOrders",
    "viewCustomers",
    "viewProducts",
    "manageProducts",
]
ALL_PERMISSIONS: tuple[Permission, ...] = get_args(Permission)

# Settings → Permissions isn't stored on the backend yet; these match the frontend's
# defaults until it is.
AGENT_ROLE_PERMISSIONS: dict[Permission, bool] = {
    "switchAiMode": True,
    "viewDashboard": False,
    "viewOrders": True,
    "manageOrders": True,
    "viewCustomers": True,
    "viewProducts": True,
    "manageProducts": False,
}

# last_active_at is written at most this often, not on every request.
LAST_ACTIVE_EVERY = timedelta(minutes=5)

# Reads the login cookie. It also adds an "Authorize" option to /docs.
session_cookie = APIKeyCookie(name=COOKIE_NAME, auto_error=False)

NOT_LOGGED_IN = HTTPException(status_code=401, detail="Not logged in")


def permissions_for(agent: HumanAgent) -> list[Permission]:
    if agent.role == "admin":
        return list(ALL_PERMISSIONS)
    return [p for p in ALL_PERMISSIONS if AGENT_ROLE_PERMISSIONS[p]]


def get_current_agent(
    db: Annotated[Session, Depends(get_db)],
    token: Annotated[str | None, Depends(session_cookie)],
) -> HumanAgent:
    """The logged-in human agent, or 401."""
    agent_id = read_access_token(token) if token else None
    agent = db.get(HumanAgent, agent_id) if agent_id is not None else None
    if agent is None or agent.status != "active":
        raise NOT_LOGGED_IN

    now = datetime.now(UTC)
    if agent.last_active_at is None or now - agent.last_active_at > LAST_ACTIVE_EVERY:
        agent.last_active_at = now
        db.commit()
    return agent


CurrentAgent = Annotated[HumanAgent, Depends(get_current_agent)]


def get_current_admin(agent: CurrentAgent) -> HumanAgent:
    """The logged-in human agent if they're an admin, or 403."""
    if agent.role != "admin":
        raise HTTPException(status_code=403, detail="Only admins can do this")
    return agent


CurrentAdmin = Annotated[HumanAgent, Depends(get_current_admin)]


def require_permission(permission: Permission):
    """A dependency that lets admins through, and agents whose role has this permission."""

    def check(agent: CurrentAgent) -> HumanAgent:
        if permission not in permissions_for(agent):
            raise HTTPException(status_code=403, detail="You don't have permission to do this")
        return agent

    return check


def allow(permission: Permission):
    """For a route's dependencies: @router.get("", dependencies=[allow("viewOrders")])."""
    return Depends(require_permission(permission))


# For a router's dependencies: every route in it needs a logged-in human agent.
LOGGED_IN = Depends(get_current_agent)
ADMIN_ONLY = Depends(get_current_admin)
