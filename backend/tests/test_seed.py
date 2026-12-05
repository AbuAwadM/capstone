import pytest
from core.config import settings
from db import seed


@pytest.mark.parametrize(
    ("url", "debug", "expected"),
    [
        ("postgresql+psycopg://u:p@localhost:5432/omnishop", True, True),
        ("postgresql://u:p@127.0.0.1/omnishop", True, True),
        # Seeding Neon from a laptop reads the local .env, where DEBUG=True.
        ("postgres://u:p@ep-cool-name.us-west-2.aws.neon.tech/neondb?sslmode=require", True, False),
        ("postgresql+psycopg://u:p@localhost:5432/omnishop", False, False),
    ],
)
def test_dev_login_is_only_created_locally_with_debug(monkeypatch, db, url, debug, expected):
    monkeypatch.setattr(settings, "DATABASE_URL", url)
    monkeypatch.setattr(settings, "DEBUG", debug)

    seed.seed_dev_admin(db)

    created = seed.get_user_by_email(db, seed.DEV_ADMIN_EMAIL) is not None
    assert created is expected
