"""Send a pretend Meta webhook to the backend on this computer, signed like a real one.

It goes through the same routes, signature check and code as Meta's own events.
Run both from the backend folder, with the same throwaway secret (it replaces the
one in .env for that command only):

    META_APP_SECRET=local-test uv run python main.py
    META_APP_SECRET=local-test uv run python -m scripts.simulate_webhook facebook-comment

Events: messenger-dm, instagram-dm, facebook-comment, instagram-comment.
"""

import argparse
import hashlib
import hmac
import json
import time
from uuid import uuid4

import httpx
from core.config import settings

OWN_ID = "sim-shop"  # stands for our Page or Instagram account


def build_event(
    kind: str,
    text: str = "Hello",
    user_id: str = "sim-customer",
    event_id: str | None = None,
    parent_id: str | None = None,
) -> tuple[str, dict]:
    """The platform (and so the route), and a body shaped like Meta's documented payload."""
    event_id = event_id or f"sim-{uuid4().hex}"
    entry = {"id": OWN_ID, "time": int(time.time())}
    if kind in ("messenger-dm", "instagram-dm"):
        platform = "facebook" if kind == "messenger-dm" else "instagram"
        entry["messaging"] = [
            {
                "sender": {"id": user_id},
                "recipient": {"id": OWN_ID},
                "timestamp": int(time.time() * 1000),
                "message": {"mid": event_id, "text": text},
            }
        ]
    elif kind == "facebook-comment":
        platform = "facebook"
        value = {
            "from": {"id": user_id, "name": "Simulated Customer"},
            "item": "comment",
            "verb": "add",
            "comment_id": event_id,
            "post_id": "sim-post",
            "parent_id": parent_id or "sim-post",
            "message": text,
            "created_time": int(time.time()),
        }
        entry["changes"] = [{"field": "feed", "value": value}]
    elif kind == "instagram-comment":
        platform = "instagram"
        value = {
            "from": {"id": user_id, "username": "simulated.customer"},
            "comment_id": event_id,
            "media": {"id": "sim-media", "media_product_type": "FEED"},
            "text": text,
        }
        if parent_id:
            value["parent_id"] = parent_id
        entry["changes"] = [{"field": "comments", "value": value}]
    else:
        raise ValueError(f"Unknown event: {kind}")
    return platform, {"object": "page" if platform == "facebook" else platform, "entry": [entry]}


def signed(body: dict, secret: str) -> tuple[bytes, dict[str, str]]:
    """The bytes to send, and the signature header Meta would add."""
    raw = json.dumps(body).encode()
    signature = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return raw, {
        "Content-Type": "application/json",
        "X-Hub-Signature-256": f"sha256={signature}",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Send a simulated Meta webhook to localhost.")
    parser.add_argument(
        "event", choices=["messenger-dm", "instagram-dm", "facebook-comment", "instagram-comment"]
    )
    parser.add_argument("--text", default="Hello from the simulator")
    parser.add_argument("--user", default="sim-customer", help="a different ID is another customer")
    parser.add_argument("--id", help="message or comment ID; reuse one to test a repeat")
    parser.add_argument("--parent", help="comment ID this comment answers")
    parser.add_argument("--bad-signature", action="store_true", help="expect a 403")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    platform, body = build_event(args.event, args.text, args.user, args.id, args.parent)
    secret = "wrong-secret" if args.bad_signature else settings.META_APP_SECRET
    if not secret:
        parser.error("META_APP_SECRET is empty; see the top of this file")
    raw, headers = signed(body, secret)
    url = f"http://localhost:{args.port}/api/webhooks/{platform}"
    response = httpx.post(url, content=raw, headers=headers, timeout=30)
    print(response.status_code, response.text)


if __name__ == "__main__":
    main()
