"""Passwords and login tokens.

Passwords are hashed with Argon2 (pwdlib). Login tokens are short-lived JWTs
signed with SECRET_KEY; the frontend sends them as "Authorization: Bearer ...".
"""

from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from core.config import settings

ALGORITHM = "HS256"

_password_hash = PasswordHash.recommended()

# Verified against when the email doesn't exist, so a login attempt takes
# the same time whether or not the account exists.
_DUMMY_HASH = _password_hash.hash("not-a-real-password")


def hash_password(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    if password_hash is None:
        _password_hash.verify(password, _DUMMY_HASH)
        return False
    return _password_hash.verify(password, password_hash)


def create_access_token(user_id: int) -> tuple[str, int]:
    """A signed token for this user, and how many seconds it's valid for."""
    lifetime = timedelta(minutes=settings.ACCESS_TOKEN_MINUTES)
    payload = {"sub": str(user_id), "exp": datetime.now(UTC) + lifetime}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM), int(
        lifetime.total_seconds()
    )


def read_access_token(token: str) -> int | None:
    """The user ID in a valid token, or None if it's invalid or expired."""
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
        return int(payload["sub"])
    except (jwt.InvalidTokenError, KeyError, ValueError):
        return None
