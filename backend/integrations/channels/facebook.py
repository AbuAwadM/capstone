"""Facebook Page: look up a customer's name, send Messenger messages and answer comments."""

import httpx
from core.config import settings

GRAPH_URL = "https://graph.facebook.com/v23.0"


def _headers() -> dict:
    return {"Authorization": f"Bearer {settings.FACEBOOK_PAGE_ACCESS_TOKEN}"}


def get_name(user_id: str, platform: str = "messenger") -> str:
    """The customer's name. A message is still saved if Meta won't share it.

    Read from the Page's chat with them: Meta's profile lookup needs extra approval.
    """
    try:
        response = httpx.get(
            f"{GRAPH_URL}/me/conversations",
            params={"platform": platform, "user_id": user_id, "fields": "participants"},
            headers=_headers(),
            timeout=2,  # Meta wants its answer within 5 seconds
        )
        response.raise_for_status()
        chats = response.json()["data"]
        people = [person for chat in chats for person in chat["participants"]["data"]]
        person = next(person for person in people if person["id"] == user_id)
        return person.get("name") or person["username"]  # Instagram only shares a username
    except (httpx.HTTPError, ValueError, KeyError, StopIteration):
        return "Instagram user" if platform == "instagram" else "Facebook user"


def send_text(to: str, text: str) -> None:
    # "me" is the Page, because the token is the Page's own token.
    response = httpx.post(
        f"{GRAPH_URL}/me/messages",
        headers=_headers(),
        json={
            "recipient": {"id": to},
            "messaging_type": "RESPONSE",
            "message": {"text": text},
        },
        timeout=15,
    )
    response.raise_for_status()


def reply_to_comment(comment_id: str, text: str) -> str | None:
    """Post a public reply under a comment. Returns the new comment's ID."""
    return post_comment(f"{comment_id}/comments", text)


def post_comment(path: str, text: str) -> str | None:
    response = httpx.post(
        f"{GRAPH_URL}/{path}", headers=_headers(), json={"message": text}, timeout=15
    )
    response.raise_for_status()
    return response.json().get("id")
