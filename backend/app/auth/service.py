"""Authentication business logic including 1-click Demo Household setup."""

from __future__ import annotations

import secrets
from uuid import UUID

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.auth.schemas import (
    AuthResponse,
    LoginRequest,
    SignupRequest,
    TokenPair,
    UserProfile,
)
from app.auth.tokens import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    parse_token_user_id,
    verify_password,
    verify_user_active,
)
from app.config import get_settings
from app.shared.exceptions import ConflictError, UnauthorizedError
from app.shared.http_client import HttpRequestOptions, request_json
from app.shared.security import (
    check_login_allowed,
    clear_failed_logins,
    record_failed_login,
)

DEMO_EMAIL = "demo@envirometer.app"
_GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"
_TRUSTED_GOOGLE_ISSUERS = frozenset(
    {"accounts.google.com", "https://accounts.google.com"}
)
_HTTP_REQUEST_TIMEOUT = 8.0


def _validate_google_claims(claims: dict[str, object]) -> tuple[str, str]:
    """Validate audience, issuer, and verified email on Google ID token claims."""
    settings = get_settings()
    expected_aud = settings.google_client_id.strip()
    if settings.is_production and not expected_aud:
        raise UnauthorizedError("Google OAuth client ID is not configured.")
    if expected_aud and claims.get("aud") != expected_aud:
        raise UnauthorizedError("Google token client audience mismatch.")
    issuer = str(claims.get("iss", "")).strip()
    if issuer and issuer not in _TRUSTED_GOOGLE_ISSUERS:
        raise UnauthorizedError("Untrusted Google token issuer.")
    if str(claims.get("email_verified", "")).lower() != "true":
        raise UnauthorizedError("Verified Google email is required.")

    email = str(claims.get("email", "")).strip().lower()
    if not email:
        raise UnauthorizedError("Google account email missing.")
    display_name = str(claims.get("name") or email.split("@")[0])[:120]
    return email, display_name


class AuthService:
    """Service managing registration, credential verification, and tokens."""

    @staticmethod
    def _issue_auth_response(user: User) -> AuthResponse:
        """Build a signed JWT pair and response envelope for an active user."""
        settings = get_settings()
        tokens = TokenPair(
            access_token=create_access_token(user.id, user.email),
            refresh_token=create_refresh_token(user.id),
            expires_in=settings.jwt_expire_minutes * 60,
        )
        return AuthResponse(
            user=UserProfile.model_validate(user),
            tokens=tokens,
        )

    @classmethod
    async def get_by_email(cls, db: AsyncSession, email: str) -> User | None:
        """Return a user matching normalized lowercase email, or None."""
        stmt = select(User).where(User.email == email.strip().lower())
        result = await db.execute(stmt)
        return result.scalar_one_or_none()

    @classmethod
    async def get_by_id(cls, db: AsyncSession, user_id: UUID) -> User | None:
        """Return a user matching UUID primary key, or None."""
        stmt = select(User).where(User.id == user_id)
        result = await db.execute(stmt)
        return result.scalar_one_or_none()

    @classmethod
    async def signup(cls, db: AsyncSession, payload: SignupRequest) -> AuthResponse:
        """Register a new user account and issue initial tokens."""
        normalized_email = payload.email.strip().lower()
        if await cls.get_by_email(db, normalized_email) is not None:
            raise ConflictError("An account with this email already exists.")

        user = User(
            email=normalized_email,
            full_name=payload.full_name,
            hashed_password=hash_password(payload.password),
        )
        db.add(user)
        await db.flush()
        await db.refresh(user)
        return cls._issue_auth_response(user)

    @classmethod
    async def login(cls, db: AsyncSession, payload: LoginRequest) -> AuthResponse:
        """Authenticate an existing user by email and password."""
        normalized_email = payload.email.strip().lower()
        check_login_allowed(normalized_email)
        user = await cls.get_by_email(db, normalized_email)
        if user is None or not verify_password(payload.password, user.hashed_password):
            remaining = record_failed_login(normalized_email)
            msg = (
                f"Invalid email or password. "
                f"{remaining} attempt(s) remaining before lockout."
            )
            raise UnauthorizedError(msg)

        verify_user_active(user)
        clear_failed_logins(normalized_email)
        return cls._issue_auth_response(user)

    @classmethod
    async def login_with_google(
        cls,
        db: AsyncSession,
        id_token: str,
        http_client: httpx.AsyncClient | None = None,
    ) -> AuthResponse:
        """Verify a Google OAuth2 ID token and sign in or provision the user."""
        try:
            claims = await request_json(
                "GET",
                _GOOGLE_TOKENINFO_URL,
                HttpRequestOptions(
                    params={"id_token": id_token},
                    timeout=_HTTP_REQUEST_TIMEOUT,
                    http_client=http_client,
                ),
            )
        except (httpx.HTTPError, ValueError) as exc:
            raise UnauthorizedError("Invalid Google authentication token.") from exc

        email, display_name = _validate_google_claims(claims)

        user = await cls.get_by_email(db, email)
        if user is None:
            user = User(
                email=email,
                full_name=display_name,
                hashed_password=hash_password(secrets.token_urlsafe(32)),
            )
            db.add(user)
            await db.flush()
            await db.refresh(user)
        verify_user_active(user)
        return cls._issue_auth_response(user)

    @classmethod
    async def get_or_create_demo_user(
        cls,
        db: AsyncSession,
    ) -> tuple[User, AuthResponse]:
        """Provision or retrieve the 1-click Demo Household account."""
        user = await cls.get_by_email(db, DEMO_EMAIL)
        if user is None:
            user = User(
                email=DEMO_EMAIL,
                full_name="Sharma Family (Demo)",
                hashed_password=hash_password(secrets.token_urlsafe(24)),
                is_demo=True,
            )
            db.add(user)
            await db.flush()
            await db.refresh(user)
        verify_user_active(user)
        return user, cls._issue_auth_response(user)

    @classmethod
    async def refresh(cls, db: AsyncSession, refresh_token: str) -> AuthResponse:
        """Validate a refresh token and rotate the JWT token pair."""
        claims = decode_token(refresh_token)
        if claims.get("type") != "refresh":
            raise UnauthorizedError("Provided token is not a refresh token.")

        user_id = parse_token_user_id(str(claims["sub"]))
        user = await cls.get_by_id(db, user_id)
        if user is None:
            raise UnauthorizedError("User associated with this token no longer exists.")

        verify_user_active(user)
        return cls._issue_auth_response(user)
