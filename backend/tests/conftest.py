"""Test setup: a real Postgres (the docker-compose one locally, the service in CI).

Tests run in their own schema, so they never touch the data in the
development database. The schema is built with the real migrations, then
emptied after every test.
"""

import os
from urllib.parse import quote

TEST_SCHEMA = "pytest_omnishop"
BASE_DATABASE_URL = os.environ.get(
    "DATABASE_URL", "postgresql+psycopg://omnishop:omnishop@localhost:5432/omnishop"
)
SEPARATOR = "&" if "?" in BASE_DATABASE_URL else "?"

# Set before the app's modules are imported: core.config reads them once.
os.environ["DATABASE_URL"] = (
    f"{BASE_DATABASE_URL}{SEPARATOR}options={quote(f'-csearch_path={TEST_SCHEMA}')}"
)
os.environ["SECRET_KEY"] = "test-secret-key-that-is-long-enough-for-hs256"
os.environ["ALLOWED_ORIGINS"] = "http://localhost:5173"
os.environ["DEBUG"] = "False"
os.environ["TELEGRAM_BOT_TOKEN"] = ""
os.environ["TELEGRAM_WEBHOOK_SECRET"] = ""

import pytest  # noqa: E402
from core.security import create_access_token  # noqa: E402
from db.base import Base  # noqa: E402
from db.database import SessionLocal, engine, normalize_url  # noqa: E402
from db.migrate import upgrade_to_head  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from integrations.channels import registry  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402

from modules.auth.service import create_user  # noqa: E402
from modules.conversations import events  # noqa: E402
from modules.conversations.models import Conversation  # noqa: E402
from modules.customers.models import Customer, CustomerIdentity  # noqa: E402


def _admin_engine():
    """An engine on the default schema, for creating and dropping the test schema."""
    return create_engine(normalize_url(BASE_DATABASE_URL))


@pytest.fixture(scope="session", autouse=True)
def database():
    admin = _admin_engine()
    with admin.begin() as connection:
        connection.execute(text(f"DROP SCHEMA IF EXISTS {TEST_SCHEMA} CASCADE"))
        connection.execute(text(f"CREATE SCHEMA {TEST_SCHEMA}"))
    upgrade_to_head()
    yield
    engine.dispose()
    with admin.begin() as connection:
        connection.execute(text(f"DROP SCHEMA IF EXISTS {TEST_SCHEMA} CASCADE"))
    admin.dispose()


@pytest.fixture(autouse=True)
def clean_state():
    yield
    tables = ", ".join(table.name for table in Base.metadata.sorted_tables)
    with engine.begin() as connection:
        connection.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    registry.reset_adapters()
    for handlers in events._handlers.values():
        handlers.clear()


@pytest.fixture
def db():
    session = SessionLocal()
    yield session
    session.close()


@pytest.fixture
def client():
    from main import app

    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def user(db):
    return create_user(
        db, email="agent@example.com", name="Test Agent", password="correct-horse", role="agent"
    )


@pytest.fixture
def auth_headers(user):
    token, _ = create_access_token(user.id)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def make_conversation(db):
    """Creates a customer with one platform identity and a conversation."""

    def make(platform="telegram", platform_user_id="1001", status="open", name="Lina"):
        customer = Customer(name=name)
        customer.identities.append(
            CustomerIdentity(platform=platform, platform_user_id=platform_user_id)
        )
        conversation = Conversation(
            customer=customer, title="Question", platform=platform, status=status
        )
        db.add(conversation)
        db.commit()
        db.refresh(conversation)
        return conversation

    return make
