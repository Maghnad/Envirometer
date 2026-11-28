"""FastAPI authentication router exposing signup, login, demo, refresh, and me."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.auth.schemas import (
    AuthResponse,
    GoogleAuthRequest,
    LoginRequest,
    MessageResponse,
    RefreshTokenRequest,
    SignupRequest,
    UserProfile,
)
from app.auth.service import AuthService
from app.auth.tokens import get_current_user
from app.config import get_settings
from app.database import get_db
from app.profiles.service import ProfileService
from app.shared.exceptions import UnauthorizedError
from app.shared.security import (
    rate_limit,
    set_csrf_cookie,
    verify_csrf_double_submit,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _set_auth_cookies(response: Response, refresh_token: str) -> None:
    """Attach HttpOnly refresh cookie, CSRF cookie, and no-store cache headers."""
    settings = get_settings()
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        samesite="lax",
        secure=settings.is_production,
        path="/auth",
        max_age=settings.refresh_expire_days * 24 * 3600,
    )
    set_csrf_cookie(response)


@router.post(
    "/signup",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit(max_requests=5, scope="auth_signup"))],
)
async def signup(
    payload: SignupRequest,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AuthResponse:
    """Register a new user account and issue initial tokens."""
    auth_response = await AuthService.signup(db, payload)
    _set_auth_cookies(response, auth_response.tokens.refresh_token)
    return auth_response


@router.post(
    "/login",
    response_model=AuthResponse,
    dependencies=[Depends(rate_limit(max_requests=5, scope="auth_login"))],
)
async def login(
    payload: LoginRequest,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AuthResponse:
    """Sign in with email and password."""
    auth_response = await AuthService.login(db, payload)
    _set_auth_cookies(response, auth_response.tokens.refresh_token)
    return auth_response


@router.post(
    "/google",
    response_model=AuthResponse,
    dependencies=[Depends(rate_limit(max_requests=10, scope="auth_google"))],
)
async def google_login(
    payload: GoogleAuthRequest,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AuthResponse:
    """Verify Google OAuth2 ID token and issue application session cookies."""
    auth_response = await AuthService.login_with_google(db, payload.id_token)
    _set_auth_cookies(response, auth_response.tokens.refresh_token)
    return auth_response


@router.post(
    "/demo",
    response_model=AuthResponse,
    dependencies=[Depends(rate_limit(max_requests=20, scope="auth_demo"))],
)
async def demo_household_login(
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AuthResponse:
    """Sign in with the pre-seeded 1-click Demo Household account."""
    user, auth_response = await AuthService.get_or_create_demo_user(db)
    await ProfileService.ensure_demo_profile(db, user.id)
    _set_auth_cookies(response, auth_response.tokens.refresh_token)
    return auth_response


@router.post(
    "/refresh",
    response_model=AuthResponse,
    dependencies=[Depends(rate_limit(max_requests=20, scope="auth_refresh"))],
)
async def refresh_tokens(
    request: Request,
    response: Response,
    db: Annotated[AsyncSession, Depends(get_db)],
    payload: RefreshTokenRequest | None = None,
    refresh_token: Annotated[str | None, Cookie()] = None,
) -> AuthResponse:
    """Rotate JWT tokens using either body refresh_token or HttpOnly cookie."""
    if payload is not None:
        token_value = payload.refresh_token
    else:
        if not refresh_token:
            raise UnauthorizedError("Refresh token missing from body and cookies.")
        verify_csrf_double_submit(
            request.cookies.get("csrf_token"),
            request.headers.get("X-CSRF-Token"),
        )
        token_value = refresh_token

    auth_response = await AuthService.refresh(db, token_value)
    _set_auth_cookies(response, auth_response.tokens.refresh_token)
    return auth_response


@router.post("/logout", response_model=MessageResponse)
async def logout(request: Request, response: Response) -> MessageResponse:
    """Clear HttpOnly refresh token and CSRF cookies."""
    if request.cookies.get("refresh_token"):
        verify_csrf_double_submit(
            request.cookies.get("csrf_token"),
            request.headers.get("X-CSRF-Token"),
        )
    response.headers["Cache-Control"] = "no-store"
    response.delete_cookie(key="refresh_token", path="/auth")
    response.delete_cookie(key="csrf_token", path="/")
    return MessageResponse(message="Signed out successfully.")


@router.get("/me", response_model=UserProfile)
async def get_me(
    response: Response,
    current_user: Annotated[User, Depends(get_current_user)],
) -> UserProfile:
    """Return profile details for the authenticated user."""
    response.headers["Cache-Control"] = "no-store"
    return UserProfile.model_validate(current_user)
