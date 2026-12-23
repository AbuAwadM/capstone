"""The create_admin command: the only way to make the first admin.

It runs against the test database: SessionLocal is swapped for the test's session.
"""

import io
import sys

import pytest
from modules.agents import create_admin
from modules.agents.models import HumanAgent


@pytest.fixture
def run(db, monkeypatch):
    """Run the command with these arguments and this standard input; returns the exit code."""
    monkeypatch.setattr(create_admin, "SessionLocal", lambda: db)
    monkeypatch.setattr(create_admin, "database_is_migrated", lambda: True)

    def run(*args: str, stdin: str = "") -> int:
        monkeypatch.setattr(sys, "argv", ["create_admin", *args])
        monkeypatch.setattr(sys, "stdin", io.StringIO(stdin))
        return create_admin.main()

    return run


def test_password_stdin_creates_an_active_admin_who_can_log_in(run, db, client):
    code = run("--password-stdin", "CI Admin", "ci@example.com", stdin="long-enough-pw\n")

    assert code == 0
    admin = db.query(HumanAgent).filter_by(email="ci@example.com").one()
    assert (admin.role, admin.status, admin.name) == ("admin", "active", "CI Admin")
    response = client.post(
        "/api/auth/login", json={"email": "ci@example.com", "password": "long-enough-pw"}
    )
    assert response.status_code == 200


def test_a_short_password_is_refused(run, db):
    assert run("--password-stdin", "CI Admin", "ci@example.com", stdin="short\n") == 1
    assert db.query(HumanAgent).count() == 0


def test_an_existing_email_is_refused(run, make_agent):
    make_agent(email="ci@example.com")
    assert run("--password-stdin", "X", "ci@example.com", stdin="long-enough-pw\n") == 1


def test_an_unmigrated_database_stops_before_asking_for_a_password(run, monkeypatch):
    monkeypatch.setattr(create_admin, "database_is_migrated", lambda: False)
    asked = []
    monkeypatch.setattr(create_admin.getpass, "getpass", lambda prompt: asked.append(prompt))

    assert run("Name", "ci@example.com") == 1
    assert asked == []
