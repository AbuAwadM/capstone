from alembic import command
from alembic.config import Config
from db.base import Base
from db.migrate import ALEMBIC_INI
from sqlalchemy import inspect, text
from tests.conftest import _admin_engine

OTHER_SCHEMA = "pytest_omnishop_migrations"


def _config(connection) -> Config:
    config = Config(str(ALEMBIC_INI))
    config.attributes["configure_logger"] = False
    config.attributes["connection"] = connection
    return config


def test_models_match_migrations():
    """Fails if a model changed without a migration (run alembic revision --autogenerate)."""
    from db.database import engine

    with engine.connect() as connection:
        command.check(_config(connection))


def test_upgrade_works_on_a_database_made_by_create_all():
    """Neon's tables were made by create_all before Alembic; the baseline must accept them."""
    admin = _admin_engine()
    try:
        with admin.begin() as connection:
            connection.execute(text(f"DROP SCHEMA IF EXISTS {OTHER_SCHEMA} CASCADE"))
            connection.execute(text(f"CREATE SCHEMA {OTHER_SCHEMA}"))
            connection.execute(text(f"SET search_path TO {OTHER_SCHEMA}"))
            # The pre-Alembic schema, without the tables and columns added since.
            old_tables = ["customers", "customer_identities", "conversations"]
            Base.metadata.create_all(
                connection, tables=[Base.metadata.tables[name] for name in old_tables]
            )
            # Added by migration 0002; the original create_all schema didn't have it.
            connection.execute(text("DROP INDEX ix_conversations_customer_id"))

            command.upgrade(_config(connection), "head")

            inspector = inspect(connection)
            assert {"users", "messages", "alembic_version"} <= set(inspector.get_table_names())
            columns = {c["name"] for c in inspector.get_columns("messages")}
            assert {"status", "error", "external_id", "author_id"} <= columns
    finally:
        with admin.begin() as connection:
            connection.execute(text(f"DROP SCHEMA IF EXISTS {OTHER_SCHEMA} CASCADE"))
        admin.dispose()


def test_existing_messages_get_a_status():
    """0002 marks old replies as sent and customer messages as received."""
    admin = _admin_engine()
    try:
        with admin.begin() as connection:
            connection.execute(text(f"DROP SCHEMA IF EXISTS {OTHER_SCHEMA} CASCADE"))
            connection.execute(text(f"CREATE SCHEMA {OTHER_SCHEMA}"))
            connection.execute(text(f"SET search_path TO {OTHER_SCHEMA}"))
            command.upgrade(_config(connection), "0001")
            connection.execute(
                text(
                    "INSERT INTO customers (id, name, created_at) VALUES (1, 'A', now());"
                    "INSERT INTO conversations (id, customer_id, title, platform, status,"
                    " ai_mode, ai_paused, last_message_at)"
                    " VALUES (1, 1, 'T', 'telegram', 'open', 'review_first', false, now());"
                    "INSERT INTO messages (conversation_id, sender, text, created_at) VALUES"
                    " (1, 'customer', 'hi', now()), (1, 'agent', 'hello', now());"
                )
            )
            command.upgrade(_config(connection), "head")
            rows = connection.execute(
                text("SELECT sender, status FROM messages ORDER BY id")
            ).all()
            assert [tuple(row) for row in rows] == [("customer", "received"), ("agent", "sent")]
    finally:
        with admin.begin() as connection:
            connection.execute(text(f"DROP SCHEMA IF EXISTS {OTHER_SCHEMA} CASCADE"))
        admin.dispose()
