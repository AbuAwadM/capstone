"""Create an active admin who can log in straight away: the way to make the first admin.

Every other human agent is invited from the Agents page. Run from the backend folder:

    uv run python -m modules.agents.create_admin "Full Name" name@example.com

It asks for the password twice and never prints it. To create the admin on the
production database, point this one command at it:

    DATABASE_URL="<Neon connection string>" uv run python -m modules.agents.create_admin ...

For scripts with no keyboard (CI), --password-stdin reads the password from the
first line of standard input instead, so it never appears in the command:

    printf '%s\n' "$PASSWORD" | uv run python -m modules.agents.create_admin --password-stdin "CI Admin" ci@example.com
"""

import argparse
import getpass
import sys

# Register every model, so SQLAlchemy can set up the relationships between them.
import db.models  # noqa: F401
from core.security import hash_password
from db.database import NOT_MIGRATED, SessionLocal, database_is_migrated
from pydantic import BaseModel, ValidationError

from modules.agents.models import HumanAgent
from modules.agents.schemas import Email, Name
from modules.auth.schemas import NewPassword


class NewAdmin(BaseModel):
    name: Name
    email: Email
    password: NewPassword


def main() -> int:
    parser = argparse.ArgumentParser(description="Create an active admin.")
    parser.add_argument("name", help='Full name, e.g. "Rana Saleh"')
    parser.add_argument("email", help="Their login email")
    parser.add_argument(
        "--password-stdin",
        action="store_true",
        help="read the password from the first line of standard input (for scripts)",
    )
    args = parser.parse_args()

    # Checked first, so you don't type a password only to be told the tables are missing.
    if not database_is_migrated():
        print(NOT_MIGRATED, file=sys.stderr)
        return 1

    if args.password_stdin:
        password = sys.stdin.readline().rstrip("\r\n")
    else:
        password = getpass.getpass("Password (at least 8 characters): ")
        if getpass.getpass("Repeat the password: ") != password:
            print("The passwords don't match.", file=sys.stderr)
            return 1
    try:
        admin = NewAdmin(name=args.name, email=args.email, password=password)
    except ValidationError as error:
        print(error, file=sys.stderr)
        return 1

    db = SessionLocal()
    try:
        if db.query(HumanAgent).filter(HumanAgent.email == admin.email).first() is not None:
            print(f"An agent with the email {admin.email} already exists.", file=sys.stderr)
            return 1
        db.add(
            HumanAgent(
                name=admin.name,
                email=admin.email,
                role="admin",
                status="active",
                password_hash=hash_password(admin.password),
            )
        )
        db.commit()
    finally:
        db.close()
    print(f"Created the admin {admin.name} <{admin.email}>. They can log in now.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
