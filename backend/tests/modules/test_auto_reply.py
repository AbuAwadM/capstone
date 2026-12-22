"""The AI answering by itself: after a Meta DM, and in the Test Customer's chat.

The AI and Meta are replaced by fakes, so nothing leaves this computer.
"""

import hashlib
import hmac
import json

import pytest
from core.config import settings
from integrations.ai_agent import router as ai_router
from integrations.channels import facebook
from modules.conversations import service
from modules.conversations.models import Conversation, Message
from modules.customers.models import Customer, CustomerIdentity
from sqlalchemy.orm import Session

from tests.conftest import log_in

URL = "/api/webhooks/facebook"
PSID = "psid-1"


@pytest.fixture(autouse=True)
def fakes(db, monkeypatch):
    """A fake AI and a fake Messenger; auto_reply's own session sees the test's data."""
    monkeypatch.setattr(settings, "META_APP_SECRET", "secret")
    monkeypatch.setattr(facebook, "get_name", lambda user_id: "Yousef")
    monkeypatch.setattr(
        service,
        "SessionLocal",
        lambda: Session(bind=db.connection(), join_transaction_mode="create_savepoint"),
    )
    asked, sent = [], []

    def fake_ask_agent(actor, message, **kwargs):
        asked.append(message)
        return {
            "reply": f"AI: {message}",
            "action": "reply",
            "ai_mode": None,
            "abuse_count": 0,
            "pause_requested": False,
            "requires_review": False,
        }

    monkeypatch.setattr(ai_router, "ask_agent", fake_ask_agent)
    monkeypatch.setattr(facebook, "send_text", lambda to, text: sent.append((to, text)))
    return asked, sent


def messenger_chat(db, **settings_) -> Conversation:
    customer = Customer(name="Yousef")
    customer.identities.append(
        CustomerIdentity(platform="facebook", platform_user_id=PSID, username="Yousef")
    )
    conversation = Conversation(
        customer=customer, title="Hi", platform="facebook", **({"ai_mode": "auto_send"} | settings_)
    )
    db.add(conversation)
    db.commit()
    return conversation


def post(client, message):
    event = {"sender": {"id": PSID}, "recipient": {"id": "page"}, **message}
    body = json.dumps({"object": "page", "entry": [{"messaging": [event]}]}).encode()
    signature = hmac.new(b"secret", body, hashlib.sha256).hexdigest()
    return client.post(URL, content=body, headers={"X-Hub-Signature-256": f"sha256={signature}"})


def texts(db, conversation) -> list[tuple[str, str]]:
    db.expire_all()
    return [
        (m.sender, m.text)
        for m in db.query(Message).filter_by(conversation_id=conversation.id).order_by(Message.id)
    ]


def test_signed_dm_gets_an_ai_reply(client, db, fakes):
    asked, sent = fakes
    conversation = messenger_chat(db)

    assert post(client, {"message": {"mid": "m_1", "text": "Do you have hoodies?"}}).status_code == 200

    assert asked == ["Do you have hoodies?"]
    assert sent == [(PSID, "AI: Do you have hoodies?")]
    assert texts(db, conversation) == [
        ("customer", "Do you have hoodies?"),
        ("agent", "AI: Do you have hoodies?"),
    ]


@pytest.mark.parametrize(
    "settings_", [{"ai_paused": True}, {"status": "closed"}, {"ai_mode": "review_first"}]
)
def test_no_reply_when_the_ai_does_not_run_the_chat(client, db, fakes, settings_):
    asked, sent = fakes
    messenger_chat(db, **settings_)

    assert post(client, {"message": {"mid": "m_1", "text": "Hello?"}}).status_code == 200

    assert asked == [] and sent == []


def test_echo_and_read_events_are_ignored(client, db, fakes):
    asked, sent = fakes
    conversation = messenger_chat(db)

    echo = {"message": {"mid": "m_2", "text": "from the Page", "is_echo": True}}
    for event in (echo, {"read": {"watermark": 1}}, {"delivery": {"mids": ["m_2"]}}):
        assert post(client, event).status_code == 200

    assert asked == [] and sent == []
    assert texts(db, conversation) == []


def test_a_failing_ai_or_send_never_fails_the_webhook(client, db, fakes, monkeypatch):
    messenger_chat(db)

    def broken(*args, **kwargs):
        raise RuntimeError("Meta is down")

    monkeypatch.setattr(facebook, "send_text", broken)

    assert post(client, {"message": {"mid": "m_1", "text": "Hi"}}).status_code == 200


def test_test_customer_message_gets_a_reply(admin_client, db, fakes):
    asked, sent = fakes
    first = admin_client.post("/api/conversations/test-customer").json()
    again = admin_client.post("/api/conversations/test-customer").json()
    assert first["id"] == again["id"]
    assert first["platform"] == "test" and first["ai_mode"] == "auto_send"

    url = f"/api/conversations/{first['id']}/customer-messages"
    response = admin_client.post(url, json={"text": "What do you sell?"})

    assert response.status_code == 201
    assert response.json()["sender"] == "customer"
    messages = admin_client.get(f"/api/conversations/{first['id']}").json()["messages"]
    assert [(m["sender"], m["text"]) for m in messages] == [
        ("customer", "What do you sell?"),
        ("agent", "AI: What do you sell?"),
    ]
    assert sent == []  # the Test Customer has no channel


def test_only_the_test_chat_takes_customer_messages(admin_client, db):
    conversation = messenger_chat(db)
    url = f"/api/conversations/{conversation.id}/customer-messages"
    assert admin_client.post(url, json={"text": "Hi"}).status_code == 400


def test_only_admins_can_use_the_ai_assistant(client, make_agent, fakes):
    asked, _ = fakes
    log_in(client, make_agent(role="agent"))

    response = client.post("/api/ai/ask", json={"message": "Sales today?", "history": []})

    assert response.status_code == 403
    assert asked == []
