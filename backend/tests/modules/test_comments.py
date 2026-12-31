"""Facebook and Instagram comments, sent as the same signed events the simulator sends."""

import httpx
import pytest
from core.config import settings
from integrations.channels import facebook, instagram
from scripts.simulate_webhook import OWN_ID, build_event, signed

CHANNELS = {"facebook": facebook, "instagram": instagram}
both = pytest.mark.parametrize("platform", ["facebook", "instagram"])


@pytest.fixture(autouse=True)
def configured(monkeypatch):
    monkeypatch.setattr(settings, "META_APP_SECRET", "secret")
    monkeypatch.setattr(settings, "FACEBOOK_PAGE_ACCESS_TOKEN", "page-token")
    monkeypatch.setattr(facebook, "get_name", lambda *args, **kwargs: "Yousef")


def send(client, kind, secret="secret", change=None, **fields):
    platform, body = build_event(kind, **fields)
    if change:
        change(body["entry"][0]["changes"][0]["value"])
    raw, headers = signed(body, secret)
    response = client.post(f"/api/webhooks/{platform}", content=raw, headers=headers)
    assert response.status_code == (200 if secret == "secret" else 403)


def inbox(client):
    return client.get("/api/conversations").json()


def texts(client, conversation):
    detail = client.get(f"/api/conversations/{conversation['id']}").json()
    return [m["text"] for m in detail["messages"]]


@both
def test_comment_is_saved_once_and_answered_publicly(admin_client, monkeypatch, platform):
    kind = f"{platform}-comment"
    send(admin_client, kind, secret="wrong", event_id="c1")
    assert inbox(admin_client) == []
    send(admin_client, kind, text="Nice!", event_id="c1")
    send(admin_client, kind, text="Nice!", event_id="c1")  # Meta's retry
    [conversation] = inbox(admin_client)
    assert conversation["is_comment"] is True
    assert texts(admin_client, conversation) == ["Nice!"]

    posts = []

    def meta_post(url, headers, json, timeout):
        posts.append((url, headers["Authorization"], json))
        return httpx.Response(200, json={"id": "r1"}, request=httpx.Request("POST", url))

    monkeypatch.setattr(httpx, "post", meta_post)
    url = f"/api/conversations/{conversation['id']}/messages"
    assert admin_client.post(url, json={"text": "Thanks"}).status_code == 201
    edge = {"facebook": "comments", "instagram": "replies"}[platform]
    assert posts == [
        (f"https://graph.facebook.com/v23.0/c1/{edge}", "Bearer page-token", {"message": "Thanks"})
    ]

    # Meta sends our own reply back, even if it doesn't say it's ours.
    send(admin_client, kind, text="Thanks", event_id="r1", parent_id="c1", user_id="unexpected")
    assert len(inbox(admin_client)) == 1
    assert texts(admin_client, conversation) == ["Nice!", "Thanks"]


@both
def test_private_chats_and_comments_never_mix(admin_client, monkeypatch, platform):
    """Otherwise the answer to a private message could be posted publicly."""
    dm = {"facebook": "messenger-dm", "instagram": "instagram-dm"}[platform]
    send(admin_client, dm, text="private 1")
    send(admin_client, f"{platform}-comment", text="public", event_id="c1")
    send(admin_client, dm, text="private 2")

    chats = {c["is_comment"]: c for c in inbox(admin_client)}
    assert len(inbox(admin_client)) == 2
    assert texts(admin_client, chats[False]) == ["private 1", "private 2"]
    assert texts(admin_client, chats[True]) == ["public"]

    sent = []
    channel = CHANNELS[platform]
    monkeypatch.setattr(channel, "send_text", lambda to, text: sent.append(("private", to)))
    monkeypatch.setattr(channel, "reply_to_comment", lambda id, text: sent.append(("public", id)))
    for is_comment in (False, True):
        url = f"/api/conversations/{chats[is_comment]['id']}/messages"
        assert admin_client.post(url, json={"text": "x"}).status_code == 201
    assert sent == [("private", "sim-customer"), ("public", "c1")]


@both
def test_replies_under_a_comment(admin_client, platform):
    kind = f"{platform}-comment"
    send(admin_client, kind, text="first", event_id="c1", user_id="sara")
    [conversation] = inbox(admin_client)
    url = f"/api/conversations/{conversation['id']}"
    admin_client.patch(url, json={"status": "closed"})

    send(admin_client, kind, text="second", event_id="c2", parent_id="c1", user_id="sara")
    [conversation] = inbox(admin_client)
    assert conversation["status"] == "open"
    assert texts(admin_client, conversation) == ["first", "second"]

    # Someone else under the same comment isn't shown as Sara.
    send(admin_client, kind, text="me too", event_id="c3", parent_id="c1", user_id="omar")
    assert len(inbox(admin_client)) == 2


@both
def test_our_own_comments_are_ignored(admin_client, platform):
    send(admin_client, f"{platform}-comment", user_id=OWN_ID)
    assert inbox(admin_client) == []


def test_other_facebook_events_are_ignored(admin_client):
    for fields in ({"verb": "edited"}, {"verb": "remove"}, {"item": "reaction"}):
        send(admin_client, "facebook-comment", change=lambda v, f=fields: v.update(f))
    assert inbox(admin_client) == []


def test_comment_without_an_author_or_text(admin_client):
    def strip(value):
        del value["from"], value["message"]

    send(admin_client, "facebook-comment", change=strip)
    [conversation] = inbox(admin_client)
    assert conversation["customer"]["name"] == "Facebook user"
    assert texts(admin_client, conversation) == ["[comment without text]"]


def test_instagram_comment_id_can_be_called_id(admin_client):
    send(admin_client, "instagram-comment", change=lambda v: v.update(id=v.pop("comment_id")))
    assert len(inbox(admin_client)) == 1


def test_meta_rejects_the_reply(admin_client, monkeypatch):
    send(admin_client, "facebook-comment")
    [conversation] = inbox(admin_client)

    def fail(*args, **kwargs):
        raise httpx.ConnectError("down")

    monkeypatch.setattr(httpx, "post", fail)
    url = f"/api/conversations/{conversation['id']}/messages"
    assert admin_client.post(url, json={"text": "x"}).status_code == 502
    assert len(texts(admin_client, conversation)) == 1
