"""How Alembic connects to the database and finds the app's tables.

The URL comes from DATABASE_URL (backend/.env locally, the dashboard on Render),
the same setting the app uses. Tests pass their own connection instead
(config.attributes["connection"]), so they never touch your development data.
"""

from logging.config import fileConfig

from alembic import context
from core.config import settings
from db.database import Base, _normalize_url
from sqlalchemy import create_engine, pool

import db.models  # noqa: F401  (registers every table on Base.metadata)

config = context.config

if config.config_file_name is not None and config.attributes.get("configure_logger", True):
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    """`alembic upgrade head --sql`: print the SQL instead of running it."""
    context.configure(
        url=_normalize_url(settings.DATABASE_URL),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_server_default=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_with(connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        # Also notice changed column defaults on the database side.
        compare_server_default=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connection = config.attributes.get("connection")
    if connection is not None:
        run_with(connection)
        return
    # NullPool: a one-off command, so no pool to keep open afterwards.
    engine = create_engine(_normalize_url(settings.DATABASE_URL), poolclass=pool.NullPool)
    with engine.connect() as connection:
        run_with(connection)
    engine.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
