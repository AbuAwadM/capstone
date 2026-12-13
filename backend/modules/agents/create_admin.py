"""Create an active admin who can log in straight away: the way to make the first admin.

Every other human agent is invited from the Agents page. Run from the backend folder:

    uv run python -m modules.agents.create_admin "Full Name" name@example.com

It asks for the password twice and never prints it. To create the admin on the
production database, point this one command at it, as with the seed script:

    DATABASE_URL="<Neon connection string>" uv run python -m modules.agents.create_admin ...
"""

import argparse
import getpass
import sys

# Register every model, so SQLAlchemy can set up the relationships between them.
import modules.conversations.models  # noqa: F401
import modules.customers.models  # noqa: F401
import modules.orders.models  # noqa: F401
import modules.products.models  # noqa: F401
from core.security import hash_password
from db.database import SessionLocal, create_tables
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
    args = parser.parse_args()

    password = getpass.getpass("Password (at least 8 characters): ")
    if getpass.getpass("Repeat the password: ") != password:
        print("The passwords don't match.", file=sys.stderr)
        return 1
    try:
        admin = NewAdmin(name=args.name, email=args.email, password=password)
    except ValidationError as error:
        print(error, file=sys.stderr)
        return 1

    create_tables()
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
