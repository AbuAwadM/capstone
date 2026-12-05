"""Upgrade the database to the latest migration.

The app runs this on startup, so a deploy brings Neon up to date by itself.
Run it by hand from backend/ with:  uv run python -m db.migrate
(or the equivalent  uv run alembic upgrade head).
"""

from pathlib import Path

from alembic import command
from alembic.config import Config

ALEMBIC_INI = Path(__file__).resolve().parent.parent / "alembic.ini"


def upgrade_to_head() -> None:
    config = Config(str(ALEMBIC_INI))
    config.attributes["configure_logger"] = False
    command.upgrade(config, "head")


if __name__ == "__main__":
    upgrade_to_head()
    print("Database is up to date.")
