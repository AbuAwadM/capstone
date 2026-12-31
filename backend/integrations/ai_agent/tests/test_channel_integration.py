"""Local isolated regression tests. No live providers or customer data."""
import base64
import hashlib
import hmac
import io
import json
from unittest.mock import Mock, MagicMock

import main  # register all ORM models
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker

from core.config import settings
from core.security import hash_password
from db import database
from integrations.ai_agent import auto_reply, checkout, conversation_safety, data_access, service, vision
from integrations.ai_agent.guardrails import ActorContext, detect_prompt_injection
from integrations.ai_agent.localization import is_reset_command, language
from integrations.ai_agent.media import AIMessageImage
from integrations.ai_agent.session_reset import reset_boundary
from integrations.ai_agent.response_safety import clean_generated_reply
from modules.agents.models import HumanAgent
from modules.conversations.models import Conversation, Message
from modules.customers.models import Customer, CustomerIdentity

ADMIN = ActorContext(role="admin", agent_id=1)
CUSTOMER = ActorContext(role="customer", customer_id=1)


@pytest.fixture
def shop(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'features.db'}")
    database.Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine, autoflush=False)
    for module in (database, auto_reply, checkout, conversation_safety, data_access):
        monkeypatch.setattr(module, "SessionLocal", sessions)
    with sessions() as db:
        db.add_all([Customer(id=1, name="Local customer"), Customer(id=2, name="Other customer"),
                    HumanAgent(id=1, name="Admin", email="ai-test@example.com", role="admin",
                               status="active", password_hash=hash_password("local-test-password"))])
        db.flush()
        db.add_all([CustomerIdentity(customer_id=1, platform="facebook", platform_user_id="123", username="Local"),
                    Conversation(id=1, customer_id=1, platform="facebook", title="Local", ai_mode="review_first"),
                    Conversation(id=2, customer_id=2, platform="facebook", title="Other", ai_mode="review_first")])
        db.commit()
    # Never the real AI: tests that need an answer set their own.
    monkeypatch.setattr(auto_reply, "ask_agent", Mock(side_effect=RuntimeError("no AI in tests")))
    yield sessions
    engine.dispose()


def add_message(shop, text, conversation_id=1, sender="customer"):
    with shop() as db:
        msg = Message(conversation_id=conversation_id, text=text, sender=sender)
        db.add(msg)
        db.flush()
        mid = msg.id
        db.commit()
        return mid


def picture():
    buf = io.BytesIO()
    Image.new("RGB", (32, 32), "red").save(buf, format="PNG")
    return buf.getvalue()
























def signed_webhook(client, monkeypatch, text=None, image=False, event_id="test-message"):
    monkeypatch.setattr(settings, "META_APP_SECRET", "test-webhook-secret")
    message = {"mid": event_id}
    if text is not None:
        message["text"] = text
    if image:
        message["attachments"] = [{"type": "image", "payload": {"url": "https://cdn.fbsbx.com/image"}}]
    body = json.dumps({"entry": [{"messaging": [{"sender": {"id": "123"}, "message": message}]}]}).encode()
    signature = hmac.new(b"test-webhook-secret", body, hashlib.sha256).hexdigest()
    return client.post("/api/webhooks/facebook", content=body, headers={"X-Hub-Signature-256": "sha256=" + signature})


def test_signed_webhook_image_reset_and_dedup(shop, monkeypatch):
    client = TestClient(main.app, base_url="https://testserver")
    assert signed_webhook(client, monkeypatch, image=True).status_code == 200
    assert signed_webhook(client, monkeypatch, image=True).status_code == 200
    with shop() as db:
        rows = db.scalars(select(Message)).all()
        assert len(rows) == 1 and rows[0].text == "[image message]"
        assert db.get(AIMessageImage, rows[0].id).platform == "facebook"
    assert signed_webhook(client, monkeypatch, "reset", event_id="reset-2").status_code == 200
    with shop() as db:
        rows = db.scalars(select(Message).order_by(Message.id)).all()
        assert len(rows) == 2 and reset_boundary(db, 1) == rows[-1].id
    client.close()








def test_caption_reset_never_creates_boundary(shop, monkeypatch):
    client = TestClient(main.app, base_url="https://testserver")
    assert signed_webhook(client, monkeypatch, "reset", image=True).status_code == 200
    with shop() as db:
        assert reset_boundary(db, 1) == 0
        mid = db.scalar(select(Message.id))
        assert db.get(AIMessageImage, mid) is not None
    client.close()


def test_stale_review_draft_is_not_delivered(shop, monkeypatch):
    client = TestClient(main.app, base_url="https://testserver")
    old = add_message(shop, "Old customer question")
    add_message(shop, "New customer question")
    assert client.post("/api/auth/login", json={"email": "ai-test@example.com", "password": "local-test-password"}).status_code == 200
    with shop() as db:
        db.get(HumanAgent, 1).last_active_at = None
        db.commit()
    send = Mock()
    monkeypatch.setattr(auto_reply.facebook, "send_text", send)
    response = client.post("/api/conversations/1/messages", json={"text": "Old AI reply", "ai_source_message_id": old})
    assert response.status_code == 409
    send.assert_not_called()
    client.close()
