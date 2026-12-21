import hashlib
import hmac
import json

import httpx
import pytest
from core.config import settings
from integrations.channels import instagram

URL = "/api/webhooks/instagram"


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setattr(settings, "META_APP_SECRET", "secret")
    monkeypatch.setattr(settings, "META_VERIFY_TOKEN", "verify-me")
    monkeypatch.setattr(settings, "FACEBOOK_PAGE_ACCESS_TOKEN", "page-token")


def post(client, message, secret="secret"):
    event = {"sender": {"id": "111"}, "recipient": {"id": "222"}, "message": message}
    body = json.dumps({"object": "instagram", "entry": [{"messaging": [event]}]}).encode()
    signature = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return client.post(URL, content=body, headers={"X-Hub-Signature-256": f"sha256={signature}"})


def test_verify_and_signature(client):
    params = {"hub.mode": "subscribe", "hub.verify_token": "verify-me", "hub.challenge": "42"}
    assert client.get(URL, params=params).text == "42"
    assert client.get(URL, params=params | {"hub.verify_token": "no"}).status_code == 403
    assert post(client, {"mid": "m_1", "text": "Hi"}, secret="wrong").status_code == 403


def test_message_is_saved_once_and_answered(admin_client, monkeypatch):
    def meta_get(url, params, **kwargs):
        assert params["platform"] == "instagram"
        people = [{"id": "222", "username": "omnishop"}, {"id": "111", "username": "yousef.jo"}]
        chats = {"data": [{"participants": {"data": people}}]}
        return httpx.Response(200, json=chats, request=httpx.Request("GET", url))

    sent = []

    def meta_post(url, headers, json, timeout):
        sent.append((headers["Authorization"], json))
        return httpx.Response(200, json={}, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "get", meta_get)
    monkeypatch.setattr(httpx, "post", meta_post)

    for message in (
        {"mid": "m_1", "text": "Hi"},
        {"mid": "m_1", "text": "Hi"},
        {"mid": "m_2", "text": "from the shop", "is_echo": True},
        {"mid": "m_3", "is_deleted": True},
    ):
        assert post(admin_client, message).status_code == 200

    [conversation] = admin_client.get("/api/conversations").json()
    assert conversation["platform"] == "instagram"
    assert conversation["customer"]["name"] == "yousef.jo"
    url = f"/api/conversations/{conversation['id']}"
    assert [m["text"] for m in admin_client.get(url).json()["messages"]] == ["Hi"]

    assert admin_client.post(f"{url}/messages", json={"text": "أهلا"}).status_code == 201
    assert sent == [
        ("Bearer page-token", {"recipient": {"id": "111"}, "message": {"text": "أهلا"}})
    ]


def test_meta_rejects_the_reply(admin_client, monkeypatch):
    monkeypatch.setattr(instagram, "get_name", lambda user_id: "Yousef")
    post(admin_client, {"mid": "m_1", "text": "Hi"})
    [conversation] = admin_client.get("/api/conversations").json()

    def fail(to, text):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(instagram, "send_text", fail)
    url = f"/api/conversations/{conversation['id']}/messages"
    response = admin_client.post(url, json={"text": "x"})
    assert response.status_code == 502
    assert response.json()["detail"] == "Instagram didn't accept the message"
