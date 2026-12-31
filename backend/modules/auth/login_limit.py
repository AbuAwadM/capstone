"""Slow down password guessing: after 10 wrong logins, an email is blocked for a while.

Kept in memory, which is enough for the single backend instance we run. A restart
clears it. Unknown emails are counted too, so a block doesn't reveal who has an account.
"""

from time import monotonic

from fastapi import HTTPException

MAX_FAILURES = 10
WINDOW_SECONDS = 15 * 60

_failures: dict[str, list[float]] = {}


def _recent(email: str) -> list[float]:
    return [t for t in _failures.get(email, []) if monotonic() - t < WINDOW_SECONDS]


def check(email: str) -> None:
    """429 if this email has had too many wrong logins."""
    if len(_recent(email)) >= MAX_FAILURES:
        raise HTTPException(
            status_code=429, detail="Too many failed logins. Try again in 15 minutes"
        )


def record_failure(email: str) -> None:
    # Forget emails whose failures have all expired, so the dict can't grow forever.
    for other in list(_failures):
        if not _recent(other):
            _failures.pop(other, None)
    _failures[email] = [*_recent(email), monotonic()]


def clear(email: str) -> None:
    _failures.pop(email, None)
