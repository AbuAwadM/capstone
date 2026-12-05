import json
from datetime import UTC, datetime

import httpx
import pytest
from integrations.channels.base import ChannelError
from integrations.channels.telegram import (
    MAX_MESSAGE_LENGTH,
    SECRET_HEADER,
    TelegramAdapter,
    split_text,
)


def adapter_with(handler, secret="s3cret"):
    client = httpx.Client(transport=httpx.MockTransport(handler))
    return TelegramAdapter("123:SECRET-TOKEN", secret, client=client)


def ok(request):
    return httpx.Response(200, json={"ok": True, "result": {"message_id": 5}})


def test_verify_request_checks_the_secret_header():
    adapter = adapter_with(ok)
    assert adapter.verify_request({SECRET_HEADER: "s3cret"}, b"{}")
    assert not adapter.verify_request({SECRET_HEADER: "wrong"}, b"{}")
    assert not adapter.verify_request({}, b"{}")


def test_without_a_secret_nothing_is_accepted():
    adapter = adapter_with(ok, secret="")
    assert not adapter.verify_request({SECRET_HEADER: ""}, b"{}")


def test_parse_text_message():
    update = {
        "update_id": 1,
        "message": {
            "message_id": 10,
            "date": 1_796_000_000,
            "chat": {"id": 42, "type": "private"},
            "from": {"id": 42, "is_bot": False, "first_name": "Omar"},
            "text": "Hi",
        },
    }
    [message] = adapter_with(ok).parse_webhook(json.dumps(update).encode())
    assert message.platform == "telegram"
    assert message.platform_user_id == "42"
    assert message.external_id == "telegram:42:10"
    assert message.text == "Hi"
    assert message.display_name == "Omar"
    assert message.username is None
    assert message.sent_at == datetime.fromtimestamp(1_796_000_000, UTC)


@pytest.mark.parametrize(
    ("fields", "expected"),
    [
        ({"photo": [{}], "caption": "this one"}, "[Photo] this one"),
        ({"voice": {}}, "[Voice message]"),
        ({"sticker": {"emoji": "👍"}}, "👍"),
        ({"dice": {}}, "[Unsupported message]"),
    ],
)
def test_messages_without_text_get_a_placeholder(fields, expected):
    update = {
        "message": {
            "message_id": 1,
            "date": 1_796_000_000,
            "chat": {"id": 1, "type": "private"},
            "from": {"id": 1, "first_name": "A"},
            **fields,
        }
    }
    [message] = adapter_with(ok).parse_webhook(json.dumps(update).encode())
    assert message.text == expected


def test_send_text_calls_send_message():
    requests = []

    def handler(request):
        requests.append(request)
        return ok(request)

    external_id = adapter_with(handler).send_text("42", "Hello")

    assert external_id == "telegram:42:5"
    assert requests[0].url.path == "/bot123:SECRET-TOKEN/sendMessage"
    assert json.loads(requests[0].content) == {"chat_id": "42", "text": "Hello"}


def test_long_replies_are_split():
    requests = []

    def handler(request):
        requests.append(json.loads(request.content)["text"])
        return ok(request)

    adapter_with(handler).send_text("42", "a" * (MAX_MESSAGE_LENGTH + 10))
    assert [len(text) for text in requests] == [MAX_MESSAGE_LENGTH, 10]


def test_split_text_prefers_line_breaks():
    assert split_text("one\ntwo\nthree", limit=8) == ["one\ntwo", "three"]
    assert split_text("") == []


def test_platform_error_is_explained_without_the_token():
    def refused(request):
        return httpx.Response(
            403, json={"ok": False, "error_code": 403, "description": "Forbidden: bot was blocked by the user"}
        )

    with pytest.raises(ChannelError) as error:
        adapter_with(refused).send_text("42", "Hello")
    assert str(error.value) == "Telegram: Forbidden: bot was blocked by the user"


def test_network_error_does_not_leak_the_token():
    def unreachable(request):
        raise httpx.ConnectError("connection failed", request=request)

    with pytest.raises(ChannelError) as error:
        adapter_with(unreachable).send_text("42", "Hello")
    assert "SECRET-TOKEN" not in str(error.value)
    assert error.value.__cause__ is None
