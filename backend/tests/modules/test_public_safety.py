"""Protections that matter once the backend is open to the internet."""

import logging

import pytest
from core.config import settings
from core.http_safety import MAX_BODY_BYTES, HideWebhookQuery
from integrations.channels import facebook
from modules.auth import login_limit
from scripts.simulate_webhook import build_event, signed

from tests.conftest import PASSWORD

URL = "/api/webhooks/facebook"


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setattr(settings, "META_APP_SECRET", "meta-secret")
    monkeypatch.setattr(settings, "META_VERIFY_TOKEN", "meta-token")
    monkeypatch.setattr(settings, "WHATSAPP_APP_SECRET", "whatsapp-secret")
    monkeypatch.setattr(settings, "WHATSAPP_VERIFY_TOKEN", "whatsapp-token")
    monkeypatch.setattr(facebook, "get_name", lambda *args, **kwargs: "Yousef")


def login(client, email, password):
    return client.post("/api/auth/login", json={"email": email, "password": password}).status_code


@pytest.mark.parametrize("exists", [True, False])
def test_too_many_wrong_passwords_block_that_email(client, make_agent, monkeypatch, exists):
    agent, other = make_agent(), make_agent()
    email = agent.email if exists else "nobody@omnishop.example"
    for _ in range(login_limit.MAX_FAILURES):
        assert login(client, email, "wrong") == 401
    assert login(client, email, PASSWORD) == 429
    assert login(client, other.email, PASSWORD) == 200

    later = login_limit.monotonic() + login_limit.WINDOW_SECONDS + 1
    monkeypatch.setattr(login_limit, "monotonic", lambda: later)
    assert login(client, email, PASSWORD) == (200 if exists else 401)


def test_a_correct_login_resets_the_count(client, make_agent):
    agent = make_agent()
    for _ in range(2):
        for _ in range(login_limit.MAX_FAILURES - 1):
            assert login(client, agent.email, "wrong") == 401
        assert login(client, agent.email, PASSWORD) == 200


@pytest.mark.parametrize("path", [URL, "/api/auth/login"])
def test_huge_requests_are_refused(client, path):
    headers = {"Content-Type": "application/json"}
    body = b"x" * (MAX_BODY_BYTES + 1)
    assert client.post(path, content=body, headers=headers).status_code == 413
    # The same without a Content-Length header.
    chunks = (b"x" * 1024 * 1024 for _ in range(5))
    assert client.post(path, content=chunks, headers=headers).status_code == 413


def test_whatsapp_and_meta_have_separate_secrets(client):
    for route, secret, status in [
        ("facebook", "meta-secret", 200),
        ("facebook", "whatsapp-secret", 403),
        ("instagram", "whatsapp-secret", 403),
        ("whatsapp", "whatsapp-secret", 200),
        ("whatsapp", "meta-secret", 403),
    ]:
        raw, headers = signed({"entry": []}, secret)
        response = client.post(f"/api/webhooks/{route}", content=raw, headers=headers)
        assert response.status_code == status, (route, secret)
    for route, token, status in [
        ("facebook", "meta-token", 200),
        ("instagram", "whatsapp-token", 403),
        ("whatsapp", "meta-token", 403),
    ]:
        params = {"hub.verify_token": token, "hub.challenge": "1"}
        assert client.get(f"/api/webhooks/{route}", params=params).status_code == status


def test_an_empty_secret_or_token_refuses_everything(client, monkeypatch):
    monkeypatch.setattr(settings, "META_APP_SECRET", "")
    monkeypatch.setattr(settings, "META_VERIFY_TOKEN", "")
    raw, headers = signed({"entry": []}, "")
    assert client.post(URL, content=raw, headers=headers).status_code == 403
    params = {"hub.verify_token": "", "hub.challenge": "1"}
    assert client.get(URL, params=params).status_code == 403


def test_signed_junk_is_a_400(client):
    raw, headers = signed([], "meta-secret")
    assert client.post(URL, content=raw, headers=headers).status_code == 400


def test_a_bad_event_is_skipped_and_the_rest_saved(admin_client, caplog):
    _, body = build_event("messenger-dm", text="good one")
    good = body["entry"][0]["messaging"][0]
    no_mid = {"sender": {"id": "1"}, "message": {"text": "customer's words"}}
    nul = {"sender": {"id": "1"}, "message": {"mid": "m_nul", "text": "customer's words\x00"}}
    body["entry"][0]["messaging"] = [no_mid, "junk", nul, good]
    raw, headers = signed(body, "meta-secret")

    with caplog.at_level(logging.WARNING, logger="uvicorn.error"):
        assert admin_client.post(URL, content=raw, headers=headers).status_code == 200

    [conversation] = admin_client.get("/api/conversations").json()
    assert conversation["title"] == "good one"
    assert caplog.text.count("Skipped") == 3
    assert "customer's words" not in caplog.text


def test_a_very_long_message_id_is_still_saved_once(admin_client):
    _, body = build_event("messenger-dm", event_id="m" * 500)
    raw, headers = signed(body, "meta-secret")
    for _ in range(2):
        assert admin_client.post(URL, content=raw, headers=headers).status_code == 200
    [conversation] = admin_client.get("/api/conversations").json()
    messages = admin_client.get(f"/api/conversations/{conversation['id']}").json()["messages"]
    assert len(messages) == 1


def test_the_verify_token_stays_out_of_the_log():
    path = "/api/webhooks/facebook?hub.verify_token=private"
    record = logging.LogRecord(
        "uvicorn.access", logging.INFO, "", 0, '%s - "%s %s HTTP/%s" %d',
        ("127.0.0.1:1", "GET", path, "1.1", 200), None,
    )
    assert HideWebhookQuery().filter(record)
    assert "private" not in record.getMessage()
    assert "/api/webhooks/facebook" in record.getMessage()
