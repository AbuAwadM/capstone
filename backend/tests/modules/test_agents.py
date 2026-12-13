import pytest
from core.security import hash_invite_token
from modules.agents.models import HumanAgent

from tests.conftest import log_in

URL = "/api/human-agents"


# ---------- Who can manage agents ----------


def test_needs_a_login(client):
    assert client.get(URL).status_code == 401


def test_agents_without_admin_role_are_refused(client, make_agent):
    log_in(client, make_agent(role="agent"))
    assert client.get(URL).status_code == 403
    assert client.post(URL, json={"name": "X", "email": "x@omnishop.example"}).status_code == 403


def test_list_never_includes_passwords_or_invite_tokens(admin_client, make_agent):
    make_agent(status="invited")
    rows = admin_client.get(URL).json()
    assert len(rows) == 2
    for row in rows:
        assert not {"password_hash", "invite_token_hash"} & row.keys()


# ---------- Inviting ----------


def test_invite_creates_an_invited_agent_and_returns_the_token_once(admin_client, db):
    response = admin_client.post(
        URL, json={"name": "  Rana Saleh ", "email": "Rana@OmniShop.example", "role": "agent"}
    )

    assert response.status_code == 201
    body = response.json()
    assert body["agent"]["name"] == "Rana Saleh"
    assert body["agent"]["email"] == "rana@omnishop.example"
    assert body["agent"]["status"] == "invited"
    assert body["invite_expires_at"]
    # Only the hash is stored.
    agent = db.get(HumanAgent, body["agent"]["id"])
    assert agent.invite_token_hash == hash_invite_token(body["invite_token"])
    assert agent.password_hash is None


def test_invite_then_accept_then_log_in(admin_client, client):
    token = admin_client.post(
        URL, json={"name": "Rana", "email": "rana@omnishop.example"}
    ).json()["invite_token"]
    admin_client.cookies.clear()  # the same client now acts as the invited person

    response = client.post(
        "/api/auth/accept-invite", json={"token": token, "password": "rana-password"}
    )
    assert response.status_code == 200
    assert response.json()["role"] == "agent"


def test_invite_rejects_an_email_already_in_use(admin_client, admin):
    response = admin_client.post(URL, json={"name": "X", "email": admin.email.upper()})
    assert response.status_code == 409


@pytest.mark.parametrize(
    "body",
    [
        {"name": "", "email": "x@omnishop.example"},
        {"name": "X", "email": "not-an-email"},
        {"name": "X", "email": "x@omnishop.example", "role": "owner"},
    ],
)
def test_invite_validates_the_body(admin_client, body):
    assert admin_client.post(URL, json=body).status_code == 422


def test_renewing_an_invite_replaces_the_old_link(admin_client, client):
    created = admin_client.post(URL, json={"name": "X", "email": "x@omnishop.example"}).json()
    old_token = created["invite_token"]

    renewed = admin_client.post(f"{URL}/{created['agent']['id']}/invite-link")
    assert renewed.status_code == 200
    assert renewed.json()["invite_token"] != old_token

    admin_client.cookies.clear()
    body = {"token": old_token, "password": "a-good-password"}
    assert client.post("/api/auth/accept-invite", json=body).status_code == 400


def test_an_accepted_invite_cant_be_renewed(admin_client, make_agent):
    agent = make_agent(status="active")
    assert admin_client.post(f"{URL}/{agent.id}/invite-link").status_code == 409


# ---------- Updating ----------


def test_update_changes_only_what_was_sent(admin_client, make_agent):
    agent = make_agent(name="Old Name")
    response = admin_client.patch(f"{URL}/{agent.id}", json={"name": "New Name"})

    assert response.status_code == 200
    assert response.json()["name"] == "New Name"
    assert response.json()["role"] == "agent"


def test_update_rejects_null_and_an_email_in_use(admin_client, make_agent, admin):
    agent = make_agent()
    assert admin_client.patch(f"{URL}/{agent.id}", json={"name": None}).status_code == 422
    assert admin_client.patch(f"{URL}/{agent.id}", json={"email": admin.email}).status_code == 409


def test_deactivate_and_reactivate(admin_client, make_agent):
    agent = make_agent()
    response = admin_client.patch(f"{URL}/{agent.id}", json={"status": "deactivated"})
    assert response.json()["status"] == "deactivated"
    response = admin_client.patch(f"{URL}/{agent.id}", json={"status": "active"})
    assert response.json()["status"] == "active"


def test_an_invited_agent_cant_be_activated_by_hand(admin_client, make_agent):
    agent = make_agent(status="invited")
    assert admin_client.patch(f"{URL}/{agent.id}", json={"status": "active"}).status_code == 409


def test_status_cant_be_set_back_to_invited(admin_client, make_agent):
    agent = make_agent()
    assert admin_client.patch(f"{URL}/{agent.id}", json={"status": "invited"}).status_code == 422


def test_an_admin_cant_deactivate_themselves(admin_client, admin, make_agent):
    make_agent(role="admin")  # so it isn't the last-admin rule that stops it
    response = admin_client.patch(f"{URL}/{admin.id}", json={"status": "deactivated"})
    assert response.status_code == 409
    assert "yourself" in response.json()["detail"]


def test_the_last_active_admin_cant_step_down(admin_client, admin, make_agent):
    # An admin who is deactivated doesn't count.
    make_agent(role="admin", status="deactivated")
    response = admin_client.patch(f"{URL}/{admin.id}", json={"role": "agent"})
    assert response.status_code == 409
    assert "only active admin" in response.json()["detail"]


def test_an_admin_can_step_down_when_another_admin_is_active(admin_client, admin, make_agent):
    make_agent(role="admin")
    response = admin_client.patch(f"{URL}/{admin.id}", json={"role": "agent"})
    assert response.status_code == 200
    # Their next request already sees the new role.
    assert admin_client.get(URL).status_code == 403


def test_update_unknown_agent(admin_client):
    assert admin_client.patch(f"{URL}/999999", json={"name": "X"}).status_code == 404


# ---------- Cancelling an invite ----------


def test_cancel_invite_deletes_a_pending_invite(admin_client, make_agent, db):
    agent = make_agent(status="invited")
    assert admin_client.delete(f"{URL}/{agent.id}").status_code == 204
    assert db.get(HumanAgent, agent.id) is None


def test_agents_who_logged_in_are_never_deleted(admin_client, make_agent):
    agent = make_agent(status="deactivated")
    assert admin_client.delete(f"{URL}/{agent.id}").status_code == 409
