"""Create a user who can log in. Run from backend/:

    uv run python -m modules.auth.cli --email you@example.com --name "Your Name" --role admin

The password is asked for (not passed on the command line, so it stays out of
the shell history). To create one on Neon, prefix the command with
DATABASE_URL="<Neon connection string>", as for the seed script.
"""

import argparse
import getpass
import sys

import db.models  # noqa: F401
from db.database import SessionLocal
from db.migrate import upgrade_to_head

from modules.auth.service import create_user, get_user_by_email

MIN_PASSWORD_LENGTH = 8


def main() -> int:
    parser = argparse.ArgumentParser(description="Create an OmniShop user.")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--role", choices=["admin", "agent"], default="agent")
    args = parser.parse_args()

    password = getpass.getpass("Password: ")
    if len(password) < MIN_PASSWORD_LENGTH:
        print(f"The password needs at least {MIN_PASSWORD_LENGTH} characters.")
        return 1
    if getpass.getpass("Repeat password: ") != password:
        print("The passwords don't match.")
        return 1

    upgrade_to_head()
    db = SessionLocal()
    try:
        if get_user_by_email(db, args.email):
            print(f"A user with the email {args.email} already exists.")
            return 1
        user = create_user(
            db, email=args.email, name=args.name, password=password, role=args.role
        )
        print(f"Created {user.role} {user.email} (id {user.id}).")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
