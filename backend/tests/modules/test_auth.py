from datetime import UTC, datetime, timedelta

import pytest
from core.security import COOKIE_NAME, create_access_token, hash_invite_token
from fastapi import Depends
from fastapi.testclient import TestClient
from main import app
from modules.auth.dependencies import require_permission

from tests.conftest import PASSWORD, log_in


def login(client, email, password=PASSWORD):
    return client.post("/api/auth/login", json={"email": email, "password": password})


# ---------- Login ----------


def test_login_sets_an_httponly_cookie_and_returns_the_agent(client, make_agent):
    agent = make_agent(role="agent")
    response = login(client, agent.email)

    assert response.status_code == 200
    body = response.json()
    assert body["email"] == agent.email
    assert body["role"] == "agent"
    assert "password_hash" not in body
    cookie = response.headers["set-cookie"]
    assert cookie.startswith(f"{COOKIE_NAME}=")
    assert "HttpOnly" in cookie
    assert "samesite=lax" in cookie.lower()


def test_login_ignores_email_case(client, make_agent):
    make_agent(email="rana@omnishop.example")
    assert login(client, "Rana@OmniShop.example").status_code == 200


def test_login_records_last_active(client, make_agent, db):
    agent = make_agent()
    assert agent.last_active_at is None
    login(client, agent.email)
    db.refresh(agent)
    assert agent.last_active_at is not None


@pytest.mark.parametrize(
    "case", ["wrong password", "unknown email", "deactivated", "invited"]
)
def test_login_fails_the_same_way_for_every_reason(client, make_agent, case):
    """One message for all of them, so the error doesn't reveal which emails exist."""
    agent = make_agent(status={"deactivated": "deactivated", "invited": "invited"}.get(case, "active"))
    email = "nobody@omnishop.example" if case == "unknown email" else agent.email
    password = "wrong-password" if case == "wrong password" else PASSWORD

    response = login(client, email, password)

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid email or password"


# ---------- Me and logout ----------


def test_me_needs_a_login(client):
    assert client.get("/api/auth/me").status_code == 401


def test_me_returns_the_agent_and_their_permissions(client, make_agent):
    agent = make_agent(role="agent")
    log_in(client, agent)

    body = client.get("/api/auth/me").json()

    assert body["id"] == agent.id
    assert "viewOrders" in body["permissions"]
    assert "manageProducts" not in body["permissions"]  # off for the Agent role by default


def test_admins_have_every_permission(admin_client):
    permissions = admin_client.get("/api/auth/me").json()["permissions"]
    assert {"manageProducts", "viewDashboard"} <= set(permissions)


def test_logout_removes_the_cookie(admin_client):
    response = admin_client.post("/api/auth/logout")
    assert response.status_code == 204
    assert admin_client.get("/api/auth/me").status_code == 401


def test_a_forged_or_expired_token_is_rejected(client, make_agent):
    agent = make_agent()
    client.cookies.set(COOKIE_NAME, create_access_token(agent.id) + "x")
    assert client.get("/api/auth/me").status_code == 401

    client.cookies.set(COOKIE_NAME, "not-a-token")
    assert client.get("/api/auth/me").status_code == 401


def test_deactivating_logs_the_agent_out_straight_away(client, make_agent, db):
    agent = make_agent()
    log_in(client, agent)
    agent.status = "deactivated"
    db.commit()
    assert client.get("/api/auth/me").status_code == 401


# ---------- Accepting an invite ----------


@pytest.fixture
def invited(make_agent, db):
    """An invited agent and the token from their invite link."""
    agent = make_agent(status="invited")
    token = "test-invite-token"
    agent.invite_token_hash = hash_invite_token(token)
    agent.invite_expires_at = datetime.now(UTC) + timedelta(days=1)
    db.commit()
    return agent, token


def test_accepting_an_invite_sets_the_password_and_logs_in(client, invited, db):
    agent, token = invited
    response = client.post(
        "/api/auth/accept-invite", json={"token": token, "password": "my-new-password"}
    )

    assert response.status_code == 200
    assert response.json()["status"] == "active"
    assert client.get("/api/auth/me").json()["id"] == agent.id
    db.refresh(agent)
    assert agent.invite_token_hash is None
    # The new password works for a fresh login.
    client.cookies.clear()
    assert login(client, agent.email, "my-new-password").status_code == 200


def test_an_invite_link_works_only_once(client, invited):
    _, token = invited
    body = {"token": token, "password": "my-new-password"}
    assert client.post("/api/auth/accept-invite", json=body).status_code == 200
    assert client.post("/api/auth/accept-invite", json=body).status_code == 400


def test_an_expired_invite_is_rejected(client, invited, db):
    agent, token = invited
    agent.invite_expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.commit()
    response = client.post(
        "/api/auth/accept-invite", json={"token": token, "password": "my-new-password"}
    )
    assert response.status_code == 400


def test_a_wrong_invite_token_is_rejected(client, invited):
    response = client.post(
        "/api/auth/accept-invite", json={"token": "wrong", "password": "my-new-password"}
    )
    assert response.status_code == 400


def test_a_short_password_is_rejected(client, invited):
    _, token = invited
    response = client.post("/api/auth/accept-invite", json={"token": token, "password": "short"})
    assert response.status_code == 422


# ---------- require_permission ----------


@pytest.fixture
def products_editor_route():
    """A throwaway route guarded by a permission the Agent role doesn't have by default."""
    path = "/test-only/manage-products"

    @app.get(path, dependencies=[Depends(require_permission("manageProducts"))])
    def guarded():
        return {"ok": True}

    yield path
    app.router.routes[:] = [r for r in app.router.routes if getattr(r, "path", None) != path]


def test_require_permission(client: TestClient, make_agent, products_editor_route):
    assert client.get(products_editor_route).status_code == 401

    log_in(client, make_agent(role="agent"))
    assert client.get(products_editor_route).status_code == 403

    client.cookies.clear()
    log_in(client, make_agent(role="admin"))
    assert client.get(products_editor_route).status_code == 200
