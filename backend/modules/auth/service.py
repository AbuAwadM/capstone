from core.security import hash_password, verify_password
from sqlalchemy.orm import Session

from modules.auth.models import User
from modules.auth.schemas import Role


def normalize_email(email: str) -> str:
    return email.strip().lower()


def get_user_by_email(db: Session, email: str) -> User | None:
    return db.query(User).filter(User.email == normalize_email(email)).first()


def authenticate(db: Session, email: str, password: str) -> User | None:
    """The active user with this email and password, or None."""
    user = get_user_by_email(db, email)
    if not verify_password(password, user.password_hash if user else None):
        return None
    if user is None or not user.is_active:
        return None
    return user


def create_user(
    db: Session, *, email: str, name: str, password: str, role: Role = "agent"
) -> User:
    user = User(
        email=normalize_email(email),
        name=name.strip(),
        password_hash=hash_password(password),
        role=role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
