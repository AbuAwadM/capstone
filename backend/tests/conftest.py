"""Shared test setup.

- Tests use their own database, "<your database>_test" (e.g. omnishop_test), created
  on the same Postgres server if it doesn't exist. Your development data is never touched.
- Its tables are built by the Alembic migrations, as on Neon, so tests run against
  the real structure (tests/test_migrations.py checks it matches the models).
- Each test runs inside a transaction that is rolled back afterwards, so tests start
  from an empty database and don't affect each other, even though the code commits.
"""

import os
from pathlib import Path

# Set before the app's settings are read. Tests talk to http://testserver, where an
# HTTPS-only cookie would never be sent back.
os.environ.setdefault("SECRET_KEY", "test-only-secret-key-not-used-anywhere-else")
os.environ["COOKIE_SECURE"] = "false"

import pytest  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from core.config import settings  # noqa: E402
from core.security import hash_password  # noqa: E402
from db.database import _normalize_url, get_db  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from integrations.ai_agent import auto_reply  # noqa: E402
from main import app  # noqa: E402  (also registers every model)
from modules.agents.models import HumanAgent  # noqa: E402
from modules.auth import login_limit  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.engine import make_url  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

PASSWORD = "correct-horse-battery"
BACKEND_DIR = Path(__file__).resolve().parents[1]


def alembic_config(connection) -> Config:
    """Alembic, pointed at this connection instead of DATABASE_URL."""
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.attributes["connection"] = connection
    config.attributes["configure_logger"] = False  # keep pytest's own logging
    return config


def _test_database_url():
    url = make_url(_normalize_url(settings.DATABASE_URL))
    return url.set(database=f"{url.database}_test")


@pytest.fixture(scope="session")
def engine():
    url = _test_database_url()
    # CREATE DATABASE can't run inside a transaction, hence AUTOCOMMIT.
    admin_engine = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin_engine.connect() as conn:
        exists = conn.execute(
            text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": url.database}
        ).scalar()
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin_engine.dispose()

    engine = create_engine(url)
    # Start empty every run (this database only holds test data), then build it
    # with the migrations, exactly as production is built.
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
        command.upgrade(alembic_config(conn), "head")
    yield engine
    engine.dispose()


@pytest.fixture(autouse=True)
def no_login_blocks():
    """The failed-login counter lives in memory, so it would carry over between tests."""
    login_limit._failures.clear()


@pytest.fixture(autouse=True)
def no_ai(monkeypatch):
    """Incoming messages make the AI answer, in its own session on the development database.
    Keep it out; the tests about the AI's answers set up their own."""

    def off():
        raise RuntimeError("The AI is off in tests")

    monkeypatch.setattr(auto_reply, "SessionLocal", off)


@pytest.fixture
def db(engine):
    """A session whose commits are undone when the test ends."""
    connection = engine.connect()
    transaction = connection.begin()
    # "create_savepoint": the code's commit() and rollback() only touch a savepoint
    # inside the outer transaction, which is rolled back below.
    session = Session(bind=connection, join_transaction_mode="create_savepoint")
    yield session
    session.close()
    transaction.rollback()
    connection.close()


@pytest.fixture
def client(db):
    """Calls the API, using the test's session for every request."""
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def make_agent(db):
    """Create a human agent: make_agent(role="admin", status="active", email=...)."""
    count = 0

    def make(role="agent", status="active", email=None, name="Test Agent") -> HumanAgent:
        nonlocal count
        count += 1
        agent = HumanAgent(
            name=name,
            email=email or f"agent{count}@omnishop.example",
            role=role,
            status=status,
            password_hash=None if status == "invited" else hash_password(PASSWORD),
        )
        db.add(agent)
        db.commit()
        return agent

    return make


def log_in(client: TestClient, agent: HumanAgent) -> None:
    """Log the test client in as this agent (it keeps the cookie, like a browser)."""
    response = client.post("/api/auth/login", json={"email": agent.email, "password": PASSWORD})
    assert response.status_code == 200, response.text


@pytest.fixture
def admin(make_agent) -> HumanAgent:
    return make_agent(role="admin", email="admin@omnishop.example", name="Admin")


@pytest.fixture
def admin_client(client, admin) -> TestClient:
    """A client logged in as an admin."""
    log_in(client, admin)
    return client
