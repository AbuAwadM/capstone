"""The Alembic migrations build exactly the tables the models describe.

If test_migrations_match_models fails, a model changed without a migration. Make one:
    uv run alembic revision --autogenerate -m "what changed"
then read the new file in migrations/versions/ before committing it.
"""

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from db.database import Base
from sqlalchemy import inspect

from tests.conftest import alembic_config


def test_migrations_match_models(engine):
    with engine.connect() as conn:
        context = MigrationContext.configure(conn, opts={"compare_server_default": True})
        differences = compare_metadata(context, Base.metadata)
    assert differences == [], f"Models and migrations differ: {differences}"


def test_every_migration_can_be_undone_and_redone(engine):
    # Postgres can undo table changes, so the whole round trip is rolled back at the end
    # and the other tests keep their database.
    with engine.connect() as conn:
        transaction = conn.begin()
        config = alembic_config(conn)
        command.downgrade(config, "base")
        assert inspect(conn).get_table_names() == ["alembic_version"]
        command.upgrade(config, "head")
        assert set(Base.metadata.tables) <= set(inspect(conn).get_table_names())
        transaction.rollback()
