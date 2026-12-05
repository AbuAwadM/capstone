from typing import Annotated

from core.security import create_access_token
from db.database import get_db
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from modules.auth.dependencies import CurrentUser
from modules.auth.schemas import LoginRequest, TokenOut, UserOut
from modules.auth.service import authenticate

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut)
def login(body: LoginRequest, db: Annotated[Session, Depends(get_db)]):
    """Log in with email and password. Returns a token for the Authorization header."""
    user = authenticate(db, body.email, body.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Wrong email or password",
        )
    token, expires_in = create_access_token(user.id)
    return TokenOut(
        access_token=token, expires_in=expires_in, user=UserOut.model_validate(user)
    )


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser):
    """The logged-in user; the frontend calls it to check a saved token."""
    return user
