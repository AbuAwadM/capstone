"""Passwords, login tokens and invite links.

- Passwords are hashed with Argon2 (pwdlib); only the hash is stored.
- A login is a signed JWT kept in an httpOnly cookie, so page scripts can't read it.
- An invite link carries a random token; only its SHA-256 hash is stored, so a
  database leak doesn't hand out working invite links.
"""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from core.config import settings

ALGORITHM = "HS256"
# The cookie the browser sends with every /api request once the human agent is logged in.
COOKIE_NAME = "omnishop_session"

password_hash = PasswordHash.recommended()  # Argon2

# Checked when the email doesn't exist, so a wrong email takes as long as a wrong
# password and the response time doesn't reveal which emails have accounts.
_DUMMY_HASH = password_hash.hash("not-a-real-password")


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed: str | None) -> bool:
    """True if the password matches. A missing hash (invite not accepted yet) never matches."""
    if hashed is None:
        password_hash.verify(password, _DUMMY_HASH)
        return False
    return password_hash.verify(password, hashed)


def create_access_token(agent_id: int) -> str:
    """A signed token saying "this is human agent <id>", valid for ACCESS_TOKEN_HOURS."""
    now = datetime.now(UTC)
    payload = {
        "sub": str(agent_id),
        "iat": now,
        "exp": now + timedelta(hours=settings.ACCESS_TOKEN_HOURS),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM)


def read_access_token(token: str) -> int | None:
    """The human agent id in a valid token, or None if it's forged, expired or malformed."""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
        return int(payload["sub"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        return None


def new_invite_token() -> tuple[str, str]:
    """A fresh invite token and its hash: the token goes in the link, the hash in the database."""
    token = secrets.token_urlsafe(32)
    return token, hash_invite_token(token)


def hash_invite_token(token: str) -> str:
    # The token is long and random, so a plain fast hash is enough (no salt needed).
    return hashlib.sha256(token.encode()).hexdigest()
