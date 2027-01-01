"""Who can call which route.

ROUTES lists every /api route and what it needs. A route added without an entry
here fails test_every_route_is_listed, so nobody adds an open route by accident.
"""

import re

import pytest
from main import app
from modules.auth import dependencies

from tests.conftest import log_in

PUBLIC = "public"  # no login (logging in, out, and accepting an invite)
LOGIN = "login"  # any logged-in human agent
ADMIN = "admin"  # admins only
# Anything else is a permission name: admins, or agents whose role has it switched on.

ROUTES: dict[tuple[str, str], str] = {
    ("POST", "/api/auth/login"): PUBLIC,
    ("POST", "/api/auth/logout"): PUBLIC,
    ("POST", "/api/auth/accept-invite"): PUBLIC,
    ("GET", "/api/auth/me"): LOGIN,
    ("GET", "/api/conversations"): LOGIN,
    ("GET", "/api/conversations/{conversation_id}"): LOGIN,
    ("POST", "/api/conversations/{conversation_id}/messages"): LOGIN,
    ("DELETE", "/api/conversations/{conversation_id}/ai-draft/{message_id}"): LOGIN,
    ("GET", "/api/webhooks/whatsapp"): PUBLIC,  # checked by the verify token
    ("POST", "/api/webhooks/whatsapp"): PUBLIC,  # checked by Meta's signature
    ("GET", "/api/webhooks/facebook"): PUBLIC,  # checked by the verify token
    ("POST", "/api/webhooks/facebook"): PUBLIC,  # checked by Meta's signature
    ("GET", "/api/webhooks/instagram"): PUBLIC,  # checked by the verify token
    ("POST", "/api/webhooks/instagram"): PUBLIC,  # checked by Meta's signature
    ("PATCH", "/api/conversations/{conversation_id}"): LOGIN,
    ("POST", "/api/conversations/test-customer"): LOGIN,
    ("POST", "/api/conversations/{conversation_id}/customer-messages"): LOGIN,
    ("GET", "/api/customers"): "viewCustomers",
    ("GET", "/api/customers/{customer_id}"): "viewCustomers",
    ("GET", "/api/orders"): "viewOrders",
    ("GET", "/api/orders/{order_id}"): "viewOrders",
    ("POST", "/api/orders"): "manageOrders",
    ("PATCH", "/api/orders/{order_id}"): "manageOrders",
    ("GET", "/api/dashboard"): "viewDashboard",
    ("GET", "/api/products"): "viewProducts",
    ("POST", "/api/products"): "manageProducts",
    ("PATCH", "/api/products/{product_id}"): "manageProducts",
    ("DELETE", "/api/products/{product_id}"): "manageProducts",
    ("PUT", "/api/products/{product_id}/image"): "manageProducts",
    ("DELETE", "/api/products/{product_id}/image"): "manageProducts",
    ("GET", "/api/products/{product_id}/image"): LOGIN,  # receipts show it too
    ("GET", "/api/categories"): "viewProducts",
    ("POST", "/api/categories"): "manageProducts",
    ("PATCH", "/api/categories/{category_id}"): "manageProducts",
    ("DELETE", "/api/categories/{category_id}"): "manageProducts",
    ("GET", "/api/human-agents"): ADMIN,
    ("GET", "/api/human-agents/{agent_id}"): ADMIN,
    ("POST", "/api/human-agents"): ADMIN,
    ("POST", "/api/human-agents/{agent_id}/invite-link"): ADMIN,
    ("PATCH", "/api/human-agents/{agent_id}"): ADMIN,
    ("DELETE", "/api/human-agents/{agent_id}"): ADMIN,
    ("POST", "/api/ai/ask"): ADMIN,
    ("POST", "/api/ai/conversations/{conversation_id}/generate"): LOGIN,
    ("PATCH", "/api/ai/conversations/{conversation_id}/mode"): "switchAiMode",
    ("PATCH", "/api/ai/conversations/{conversation_id}/pause"): "switchAiMode",
    ("POST", "/api/ai/conversations/{conversation_id}/reset"): "switchAiMode",
}


def api_routes() -> set[tuple[str, str]]:
    return {
        (method.upper(), path)
        for path, operations in app.openapi()["paths"].items()
        if path.startswith("/api/")
        for method in operations
    }


def url(path: str) -> str:
    """Fill every {param} with 1: the checks run before the route looks anything up."""
    return re.sub(r"\{[^}]+\}", "1", path)


def test_every_route_is_listed():
    assert api_routes() == set(ROUTES), "Add the new route to ROUTES with what it needs"


@pytest.mark.parametrize(
    ("method", "path"), [route for route, need in ROUTES.items() if need != PUBLIC]
)
def test_needs_a_login(client, method, path):
    response = client.request(method, url(path))
    assert response.status_code == 401


@pytest.mark.parametrize(
    ("method", "path", "permission"),
    [(*route, need) for route, need in ROUTES.items() if need not in (PUBLIC, LOGIN, ADMIN)],
)
def test_agents_need_the_permission(client, make_agent, monkeypatch, method, path, permission):
    monkeypatch.setitem(dependencies.AGENT_ROLE_PERMISSIONS, permission, False)
    log_in(client, make_agent(role="agent"))

    response = client.request(method, url(path))

    assert response.status_code == 403
    assert response.json()["detail"] == "You don't have permission to do this"


@pytest.mark.parametrize(
    ("method", "path"), [route for route, need in ROUTES.items() if need == ADMIN]
)
def test_agents_cant_use_admin_routes(client, make_agent, method, path):
    # Even with every switch on, the Agent role can't manage agents.
    log_in(client, make_agent(role="agent"))
    assert client.request(method, url(path)).status_code == 403


@pytest.mark.parametrize(
    ("method", "path"),
    [route for route, need in ROUTES.items() if need not in (PUBLIC, ADMIN)],
)
def test_admins_and_permitted_agents_get_past_the_checks(
    client, make_agent, monkeypatch, method, path
):
    """With the permission on, the request reaches the route (404/422, not 401/403)."""
    for permission in dependencies.ALL_PERMISSIONS:
        monkeypatch.setitem(dependencies.AGENT_ROLE_PERMISSIONS, permission, True)
    log_in(client, make_agent(role="agent"))

    response = client.request(method, url(path))

    assert response.status_code not in (401, 403), response.text
