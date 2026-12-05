from datetime import UTC, datetime, timedelta

import jwt
from core.config import settings


def login(client, email="agent@example.com", password="correct-horse"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_login_returns_a_token_that_opens_the_api(client, user):
    response = login(client)
    assert response.status_code == 200
    body = response.json()
    assert body["user"] == {
        "id": user.id,
        "email": "agent@example.com",
        "name": "Test Agent",
        "role": "agent",
    }
    headers = {"Authorization": f"Bearer {body['access_token']}"}
    assert client.get("/api/auth/me", headers=headers).json()["id"] == user.id
    assert client.get("/api/conversations", headers=headers).status_code == 200


def test_email_is_not_case_sensitive(client, user):
    assert login(client, email="  Agent@Example.COM ").status_code == 200


def test_wrong_password_and_unknown_email_get_the_same_answer(client, user):
    wrong_password = login(client, password="nope")
    unknown_email = login(client, email="nobody@example.com")
    assert wrong_password.status_code == unknown_email.status_code == 401
    assert wrong_password.json() == unknown_email.json()


def test_deactivated_user_cannot_log_in_or_use_a_token(client, db, user, auth_headers):
    user.is_active = False
    db.commit()
    assert login(client).status_code == 401
    assert client.get("/api/auth/me", headers=auth_headers).status_code == 401


def test_password_is_hashed(user):
    assert user.password_hash != "correct-horse"
    assert user.password_hash.startswith("$argon2")


def test_api_needs_a_valid_token(client, user):
    assert client.get("/api/conversations").status_code == 401
    bad = {"Authorization": "Bearer not-a-token"}
    assert client.get("/api/conversations", headers=bad).status_code == 401

    expired = jwt.encode(
        {"sub": str(user.id), "exp": datetime.now(UTC) - timedelta(minutes=1)},
        settings.SECRET_KEY,
        algorithm="HS256",
    )
    headers = {"Authorization": f"Bearer {expired}"}
    assert client.get("/api/conversations", headers=headers).status_code == 401

    forged = jwt.encode({"sub": str(user.id)}, "a-different-secret-key-of-the-same-length!", algorithm="HS256")
    headers = {"Authorization": f"Bearer {forged}"}
    assert client.get("/api/conversations", headers=headers).status_code == 401


def test_health_needs_no_login(client):
    assert client.get("/health").json() == {"status": "ok"}
