import hashlib
import hmac
import json

import httpx
import pytest
from core.config import settings
from integrations.channels import whatsapp
from modules.auth import dependencies

from tests.conftest import log_in

URL = "/api/webhooks/whatsapp"


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setattr(settings, "WHATSAPP_APP_SECRET", "secret")
    monkeypatch.setattr(settings, "WHATSAPP_VERIFY_TOKEN", "verify-me")


def post(client, message_id="wamid.1", text="مرحبا", secret="secret"):
    value = {
        "contacts": [{"wa_id": "962790000000", "profile": {"name": "Sara"}}],
        "messages": [
            {"from": "962790000000", "id": message_id, "type": "text", "text": {"body": text}}
        ],
    }
    body = json.dumps({"entry": [{"changes": [{"value": value}]}]}).encode()
    signature = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return client.post(URL, content=body, headers={"X-Hub-Signature-256": f"sha256={signature}"})


def test_verify(client):
    params = {"hub.mode": "subscribe", "hub.verify_token": "verify-me", "hub.challenge": "42"}
    assert client.get(URL, params=params).text == "42"
    assert client.get(URL, params=params | {"hub.verify_token": "no"}).status_code == 403


def test_wrong_signature(client):
    assert post(client, secret="wrong").status_code == 403


def test_message_is_saved_once_and_answered(admin_client, monkeypatch):
    assert post(admin_client).status_code == 200
    assert post(admin_client).status_code == 200  # Meta's retry
    assert post(admin_client, "wamid.2", "السعر؟").status_code == 200
    [conversation] = admin_client.get("/api/conversations").json()
    url = f"/api/conversations/{conversation['id']}"
    assert [m["text"] for m in admin_client.get(url).json()["messages"]] == ["مرحبا", "السعر؟"]

    sent = []
    monkeypatch.setattr(whatsapp, "send_text", lambda to, text: sent.append((to, text)))
    assert admin_client.post(f"{url}/messages", json={"text": "أهلا"}).status_code == 201
    assert sent == [("962790000000", "أهلا")]

    def fail(to, text):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(whatsapp, "send_text", fail)
    assert admin_client.post(f"{url}/messages", json={"text": "x"}).status_code == 502
    assert len(admin_client.get(url).json()["messages"]) == 3


def test_resolve_is_saved_and_next_message_opens_a_new_chat(admin_client):
    post(admin_client)
    [conversation] = admin_client.get("/api/conversations").json()
    url = f"/api/conversations/{conversation['id']}"
    assert admin_client.patch(url, json={"status": "closed"}).status_code == 200
    assert admin_client.get(url).json()["status"] == "closed"
    post(admin_client, "wamid.2")
    assert len(admin_client.get("/api/conversations").json()) == 2


def test_ai_mode_needs_the_permission(client, make_agent, monkeypatch):
    post(client)
    monkeypatch.setitem(dependencies.AGENT_ROLE_PERMISSIONS, "switchAiMode", False)
    log_in(client, make_agent(role="agent"))
    [conversation] = client.get("/api/conversations").json()
    url = f"/api/conversations/{conversation['id']}"
    assert client.patch(url, json={"ai_paused": True}).status_code == 403
    assert client.patch(url, json={"status": "pending"}).status_code == 200
