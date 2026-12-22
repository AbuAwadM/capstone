from core.config import settings
from sqlalchemy import MetaData, create_engine, inspect
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker


def _normalize_url(url: str) -> str:
    """Make sure SQLAlchemy uses the psycopg (v3) driver for Postgres.

    Hosting providers often hand out URLs starting with "postgres://" or
    "postgresql://", which SQLAlchemy would map to the old psycopg2 driver.
    """
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix) :]
    return url


engine = create_engine(
    _normalize_url(settings.DATABASE_URL),
    # Check connections before use so a restarted database doesn't
    # leave the app holding dead connections.
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Fixed names for indexes and constraints, so a later migration can find them by name
# (e.g. to drop a unique constraint) and every database gets the same names.
# Check constraints aren't listed: the models already name each one.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

Base = declarative_base(metadata=MetaData(naming_convention=NAMING_CONVENTION))


def database_is_migrated() -> bool:
    """True once Alembic has built the tables (uv run alembic upgrade head)."""
    return inspect(engine).has_table("alembic_version")


NOT_MIGRATED = "The database has no tables yet. Create them first with:  uv run alembic upgrade head"


def get_db():
    """Dependency that provides a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
