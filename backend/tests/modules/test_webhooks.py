import json

import httpx
from integrations.channels import registry
from integrations.channels.telegram import SECRET_HEADER, TelegramAdapter
from modules.conversations import events
from modules.conversations.models import Conversation, Message
from modules.customers.models import CustomerIdentity
from tests.fakes import FakeAdapter

SECRET = "webhook-secret"


def telegram_update(message_id=1, chat_id=4242, text="Is the smart watch in stock?", **extra):
    message = {
        "message_id": message_id,
        "date": 1_796_000_000 + message_id,
        "chat": {"id": chat_id, "type": "private"},
        "from": {"id": chat_id, "is_bot": False, "first_name": "Lina", "last_name": "Nasser",
                 "username": "lina_n"},
        **extra,
    }
    if text is not None:
        message["text"] = text
    return {"update_id": 900 + message_id, "message": message}


def connect_telegram():
    transport = httpx.MockTransport(lambda request: httpx.Response(200, json={"ok": True}))
    registry.register_adapter(
        "telegram", TelegramAdapter("123:token", SECRET, client=httpx.Client(transport=transport))
    )


def post(client, update, secret=SECRET):
    return client.post(
        "/api/webhooks/telegram", content=json.dumps(update), headers={SECRET_HEADER: secret}
    )


def test_first_message_creates_customer_and_conversation(client, db):
    connect_telegram()
    published = []
    events.subscribe("message_received", published.append)

    response = post(client, telegram_update())

    assert response.status_code == 200
    identity = db.query(CustomerIdentity).one()
    assert (identity.platform, identity.platform_user_id, identity.username) == (
        "telegram", "4242", "lina_n",
    )
    assert identity.customer.name == "Lina Nasser"
    conversation = db.query(Conversation).one()
    assert (conversation.platform, conversation.status, conversation.title) == (
        "telegram", "open", "Is the smart watch in stock?",
    )
    message = db.query(Message).one()
    assert (message.sender, message.status, message.external_id) == (
        "customer", "received", "telegram:4242:1",
    )
    assert published == [message.id]


def test_later_messages_join_the_conversation_and_reopen_it(client, db):
    connect_telegram()
    post(client, telegram_update(message_id=1))
    conversation = db.query(Conversation).one()
    conversation.status = "closed"
    db.commit()

    post(client, telegram_update(message_id=2, text="Hello again"))

    db.refresh(conversation)
    assert db.query(Conversation).count() == 1
    assert conversation.status == "open"
    assert [m.text for m in conversation.messages] == ["Is the smart watch in stock?", "Hello again"]


def test_a_message_delivered_twice_is_stored_once(client, db):
    connect_telegram()
    published = []
    events.subscribe("message_received", published.append)

    assert post(client, telegram_update()).status_code == 200
    assert post(client, telegram_update()).status_code == 200

    assert db.query(Message).count() == 1
    assert len(published) == 1


def test_wrong_secret_is_refused(client, db):
    connect_telegram()
    assert post(client, telegram_update(), secret="guess").status_code == 403
    assert db.query(Message).count() == 0


def test_channel_that_isnt_connected_is_404(client):
    assert post(client, telegram_update()).status_code == 404
    assert client.post("/api/webhooks/myspace", content=b"{}").status_code == 404


def test_group_chats_and_other_updates_are_acknowledged_and_ignored(client, db):
    connect_telegram()
    group = telegram_update()
    group["message"]["chat"]["type"] = "group"
    assert post(client, group).status_code == 200
    assert post(client, {"update_id": 1, "edited_message": {}}).status_code == 200
    assert post(client, "not even an object").status_code == 200
    assert db.query(Message).count() == 0


def test_webhook_needs_no_login_token(client):
    connect_telegram()
    # The platform's secret replaces the login token; no Authorization header here.
    assert post(client, telegram_update()).status_code == 200


def test_any_registered_platform_uses_the_same_endpoint(client, db):
    """A new channel needs only an adapter: storage and events are shared."""
    registry.register_adapter("whatsapp", FakeAdapter("whatsapp"))

    response = client.post(
        "/api/webhooks/whatsapp", content=b"m1", headers={"x-fake-secret": "ok"}
    )

    assert response.status_code == 200
    conversation = db.query(Conversation).one()
    assert conversation.platform == "whatsapp"
    assert conversation.customer.name == "New Customer"


def test_reply_reaches_the_customer_who_wrote_in(client, db, auth_headers):
    """The full round trip: a Telegram message in, an agent's reply out to the same chat."""
    sent = []

    def telegram_api(request):
        sent.append(json.loads(request.content))
        return httpx.Response(200, json={"ok": True, "result": {"message_id": 77}})

    registry.register_adapter(
        "telegram",
        TelegramAdapter(
            "123:token", SECRET, client=httpx.Client(transport=httpx.MockTransport(telegram_api))
        ),
    )
    post(client, telegram_update(chat_id=4242))
    conversation = db.query(Conversation).one()

    reply = client.post(
        f"/api/conversations/{conversation.id}/messages",
        json={"text": "Yes, it's in stock!"},
        headers=auth_headers,
    ).json()

    assert sent == [{"chat_id": "4242", "text": "Yes, it's in stock!"}]
    assert reply["status"] == "sent"
