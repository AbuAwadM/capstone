from integrations.channels import registry
from modules.conversations import events
from modules.conversations.models import Message
from tests.fakes import FakeAdapter


def test_list_and_detail(client, auth_headers, make_conversation, db):
    conversation = make_conversation()
    db.add(Message(conversation_id=conversation.id, sender="customer", text="Hi"))
    db.commit()

    inbox = client.get("/api/conversations", headers=auth_headers).json()
    assert [c["id"] for c in inbox] == [conversation.id]
    assert inbox[0]["customer"]["name"] == "Lina"

    detail = client.get(f"/api/conversations/{conversation.id}", headers=auth_headers).json()
    assert [(m["sender"], m["text"], m["status"]) for m in detail["messages"]] == [
        ("customer", "Hi", "received")
    ]


def test_unknown_conversation_is_404(client, auth_headers):
    assert client.get("/api/conversations/999", headers=auth_headers).status_code == 404
    assert client.patch("/api/conversations/999", json={}, headers=auth_headers).status_code == 404
    response = client.post(
        "/api/conversations/999/messages", json={"text": "hi"}, headers=auth_headers
    )
    assert response.status_code == 404


def test_update_changes_only_the_fields_sent(client, auth_headers, make_conversation):
    conversation = make_conversation()
    url = f"/api/conversations/{conversation.id}"

    body = client.patch(url, json={"ai_paused": True}, headers=auth_headers).json()
    assert (body["ai_paused"], body["ai_mode"], body["status"]) == (True, "review_first", "open")

    body = client.patch(
        url, json={"ai_paused": False, "ai_mode": "auto_send"}, headers=auth_headers
    ).json()
    assert (body["ai_paused"], body["ai_mode"]) == (False, "auto_send")

    body = client.patch(url, json={"status": "closed"}, headers=auth_headers).json()
    assert body["status"] == "closed"
    # Saved, not just echoed back.
    assert client.get(url, headers=auth_headers).json()["status"] == "closed"


def test_update_rejects_unknown_values(client, auth_headers, make_conversation):
    conversation = make_conversation()
    response = client.patch(
        f"/api/conversations/{conversation.id}", json={"status": "archived"}, headers=auth_headers
    )
    assert response.status_code == 422


def test_reply_is_delivered_through_the_channel(client, auth_headers, make_conversation, user, db):
    adapter = FakeAdapter("telegram")
    registry.register_adapter("telegram", adapter)
    published = []
    events.subscribe("message_sent", published.append)
    conversation = make_conversation(platform_user_id="1001", status="closed")

    response = client.post(
        f"/api/conversations/{conversation.id}/messages",
        json={"text": "  On its way!  "},
        headers=auth_headers,
    )

    assert response.status_code == 201
    message = response.json()
    assert (message["sender"], message["text"], message["status"]) == ("agent", "On its way!", "sent")
    assert adapter.sent == [("1001", "On its way!")]
    assert published == [message["id"]]

    stored = db.get(Message, message["id"])
    assert stored.author_id == user.id
    assert stored.external_id == "telegram:1001:1"
    db.refresh(conversation)
    # A reply reopens a closed conversation and moves it to the top of the inbox.
    assert conversation.status == "open"


def test_reply_on_a_channel_that_isnt_connected_is_kept_as_failed(
    client, auth_headers, make_conversation
):
    conversation = make_conversation(platform="whatsapp")
    url = f"/api/conversations/{conversation.id}/messages"

    message = client.post(url, json={"text": "Hello"}, headers=auth_headers).json()

    assert message["status"] == "failed"
    assert message["error"] == "WhatsApp isn't connected."
    detail = client.get(f"/api/conversations/{conversation.id}", headers=auth_headers).json()
    assert [m["status"] for m in detail["messages"]] == ["failed"]


def test_reply_the_platform_refuses_is_kept_as_failed(client, auth_headers, make_conversation):
    registry.register_adapter(
        "telegram", FakeAdapter("telegram", fail_with="Telegram: bot was blocked by the user")
    )
    published = []
    events.subscribe("message_sent", published.append)
    conversation = make_conversation()

    message = client.post(
        f"/api/conversations/{conversation.id}/messages",
        json={"text": "Hello"},
        headers=auth_headers,
    ).json()

    assert message["status"] == "failed"
    assert message["error"] == "Telegram: bot was blocked by the user"
    assert published == []


def test_empty_reply_is_rejected(client, auth_headers, make_conversation):
    conversation = make_conversation()
    response = client.post(
        f"/api/conversations/{conversation.id}/messages", json={"text": "   "}, headers=auth_headers
    )
    assert response.status_code == 422
