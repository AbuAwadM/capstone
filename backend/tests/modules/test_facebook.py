import hashlib
import hmac
import json

import httpx
import pytest
from core.config import settings
from integrations.channels import facebook

URL = "/api/webhooks/facebook"


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setattr(settings, "META_APP_SECRET", "secret")
    monkeypatch.setattr(settings, "META_VERIFY_TOKEN", "verify-me")
    monkeypatch.setattr(facebook, "get_name", lambda user_id: "Yousef")


def post(client, message, secret="secret"):
    event = {"sender": {"id": "111"}, "recipient": {"id": "222"}, **message}
    body = json.dumps({"object": "page", "entry": [{"messaging": [event]}]}).encode()
    signature = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return client.post(URL, content=body, headers={"X-Hub-Signature-256": f"sha256={signature}"})


def text(mid, body):
    return {"message": {"mid": mid, "text": body}}


def test_verify(client):
    params = {"hub.mode": "subscribe", "hub.verify_token": "verify-me", "hub.challenge": "42"}
    assert client.get(URL, params=params).text == "42"
    assert client.get(URL, params=params | {"hub.verify_token": "no"}).status_code == 403


def test_wrong_signature(client):
    assert post(client, text("m_1", "Hi"), secret="wrong").status_code == 403


def test_message_is_saved_once_and_answered(admin_client, monkeypatch):
    image = {"message": {"mid": "m_2", "attachments": [{"type": "image"}]}}
    echo = {"message": {"mid": "m_3", "text": "from the Page", "is_echo": True}}
    for event in (text("m_1", "Hi"), text("m_1", "Hi"), image, echo, {"read": {"watermark": 1}}):
        assert post(admin_client, event).status_code == 200

    [conversation] = admin_client.get("/api/conversations").json()
    assert conversation["platform"] == "facebook"
    assert conversation["customer"]["name"] == "Yousef"
    url = f"/api/conversations/{conversation['id']}"
    assert [m["text"] for m in admin_client.get(url).json()["messages"]] == [
        "Hi",
        "[image message]",
    ]

    sent = []
    monkeypatch.setattr(facebook, "send_text", lambda to, text: sent.append((to, text)))
    assert admin_client.post(f"{url}/messages", json={"text": "أهلا"}).status_code == 201
    assert sent == [("111", "أهلا")]

    def fail(to, text):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(facebook, "send_text", fail)
    response = admin_client.post(f"{url}/messages", json={"text": "x"})
    assert response.status_code == 502
    assert response.json()["detail"] == "Messenger didn't accept the message"
