"""Instagram messages, sent through the Facebook Page linked to the Instagram account."""

import httpx

from integrations.channels import facebook


def get_name(user_id: str) -> str:
    return facebook.get_name(user_id, platform="instagram")


def send_text(to: str, text: str) -> None:
    # Instagram uses the linked Page's token, so there is no separate one to set up.
    response = httpx.post(
        f"{facebook.GRAPH_URL}/me/messages",
        headers=facebook._headers(),
        json={"recipient": {"id": to}, "message": {"text": text}},
        timeout=15,
    )
    response.raise_for_status()


def reply_to_comment(comment_id: str, text: str) -> str | None:
    """Post a public reply under a comment. Returns the new comment's ID."""
    return facebook.post_comment(f"{comment_id}/replies", text)
