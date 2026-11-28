"""Password hashing, HS256 JWT token helpers, and FastAPI user dependency."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

import bcrypt
import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.config import get_settings
from app.database import get_db
from app.shared.exceptions import ForbiddenError, UnauthorizedError

_BEARER_SCHEME = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt with random salt."""
    encoded = password.encode("utf-8")
    return bcrypt.hashpw(encoded, bcrypt.gensalt(rounds=12)).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against a stored bcrypt digest."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except ValueError:
        return False


def create_access_token(user_id: UUID, email: str) -> str:
    """Create a short-lived HS256 access token."""
    settings = get_settings()
    now = datetime.now(UTC)
    payload: dict[str, str | int] = {
        "sub": str(user_id),
        "email": email,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.jwt_expire_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def create_refresh_token(user_id: UUID) -> str:
    """Create a longer-lived HS256 refresh token."""
    settings = get_settings()
    now = datetime.now(UTC)
    payload: dict[str, str | int] = {
        "sub": str(user_id),
        "type": "refresh",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(days=settings.refresh_expire_days)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_token(token: str) -> dict[str, object]:
    """Decode and verify signature and expiration of an HS256 JWT token."""
    settings = get_settings()
    try:
        decoded: dict[str, object] = jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "type"]},
        )
    except InvalidTokenError as exc:
        raise UnauthorizedError("Invalid or expired authentication token.") from exc
    return decoded


def parse_token_user_id(subject: str) -> UUID:
    """Parse a UUID subject claim or raise UnauthorizedError."""
    try:
        return UUID(subject)
    except ValueError as exc:
        raise UnauthorizedError("Malformed token subject identifier.") from exc


def verify_user_active(user: User) -> None:
    """Ensure the authenticated account is active."""
    if not user.is_active:
        raise ForbiddenError("User account is deactivated.")


async def get_current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(_BEARER_SCHEME),
    ],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    """Resolve and validate the currently authenticated user from Bearer JWT."""
    if credentials is None or not credentials.credentials:
        raise UnauthorizedError("Authentication credentials were not provided.")

    payload = decode_token(credentials.credentials)
    if payload.get("type") != "access":
        raise UnauthorizedError("Access token required.")

    user_id = parse_token_user_id(str(payload["sub"]))
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if user is None:
        raise UnauthorizedError("User associated with this token no longer exists.")

    verify_user_active(user)
    return user
