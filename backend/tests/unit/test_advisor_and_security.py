from __future__ import annotations

from uuid import uuid4

import pytest
from httpx import AsyncClient
from starlette.requests import Request

from app.advisor.graph import AdvisorState, _deterministic_grounded_reply
from app.advisor.schemas import GroundedTelemetryRef
from app.auth.models import User
from app.auth.tokens import (
    create_access_token,
    decode_token,
    parse_token_user_id,
    verify_password,
    verify_user_active,
)
from app.config import get_settings
from app.database import _normalize_database_url
from app.shared.exceptions import (
    ForbiddenError,
    RateLimitExceededError,
    UnauthorizedError,
)
from app.shared.naqi import NAQIBand
from app.shared.security import rate_limit, reset_rate_limits, sanitize_required_text


def _make_state(question: str, naqi: int = 330) -> AdvisorState:
    return {
        "question": question,
        "telemetry": GroundedTelemetryRef(
            city="Delhi NCR",
            outdoor_naqi=naqi,
            outdoor_band=NAQIBand.VERY_POOR if naqi > 300 else NAQIBand.MODERATE,
            cleanest_window="14:00 - 16:00",
            projected_indoor_naqi=58,
            pm25_avoided_ugm3=110.0,
            co2e_saved_kg_per_year=680.0,
        ),
        "guidance_note": "Stay safe.",
        "reply": "",
        "mode": "deterministic_grounded",
    }


def test_advisor_deterministic_branches() -> None:
    assert "Avoid outdoor toddler play" in _deterministic_grounded_reply(
        _make_state("Can my toddler play outside?", naqi=330)
    )
    assert "relatively safer" in _deterministic_grounded_reply(
        _make_state("Is it safe for kids outside?", naqi=120)
    )
    assert "Cleanest Window Finder" in _deterministic_grounded_reply(
        _make_state("When should I open windows?")
    )
    assert "indoor mitigation" in _deterministic_grounded_reply(
        _make_state("Should I turn on my HEPA purifier?")
    )
    assert "commute & cooking swaps" in _deterministic_grounded_reply(
        _make_state("Should I switch car commute to metro?")
    )
    assert "Cleanest Window is" in _deterministic_grounded_reply(
        _make_state("What is my general status today?")
    )


def test_security_helpers_and_tokens() -> None:
    assert sanitize_required_text("<b>Clean</b> Delhi") == "Clean Delhi"
    with pytest.raises(ValueError):
        sanitize_required_text("<b>x</b>", field_label="City")

    assert verify_password("secret", "not-a-valid-bcrypt-hash") is False
    with pytest.raises(UnauthorizedError):
        decode_token("invalid.jwt.token")
    with pytest.raises(UnauthorizedError):
        parse_token_user_id("not-a-uuid")

    inactive = User(
        email="off@example.com",
        full_name="Inactive",
        hashed_password="hash",
        is_active=False,
    )
    with pytest.raises(ForbiddenError):
        verify_user_active(inactive)

    assert _normalize_database_url("postgres://u:p@h/db").startswith(
        "postgresql+asyncpg://"
    )
    assert _normalize_database_url("postgresql://u:p@h/db").startswith(
        "postgresql+asyncpg://"
    )


@pytest.mark.asyncio
async def test_rate_limiter_and_auth_refresh_edge_cases(
    async_client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    reset_rate_limits()
    monkeypatch.setenv("APP_ENV", "development")
    get_settings.cache_clear()
    limiter = rate_limit(max_requests=2, window_seconds=60, scope="unit_test")
    req = Request({"type": "http", "client": ("127.0.0.1", 12345), "headers": []})
    await limiter(req)
    await limiter(req)
    with pytest.raises(RateLimitExceededError):
        await limiter(req)

    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()

    # Missing refresh token -> 401
    assert (await async_client.post("/auth/refresh")).status_code == 401

    # Access token passed as refresh token -> 401
    bad_refresh = create_access_token(uuid4(), "a@example.com")
    r_wrong = await async_client.post(
        "/auth/refresh",
        json={"refresh_token": bad_refresh},
    )
    assert r_wrong.status_code == 401

    # Cookie-based refresh requires double-submit X-CSRF-Token header
    demo_res = await async_client.post("/auth/demo")
    assert demo_res.status_code == 200
    csrf_cookie = demo_res.cookies.get("csrf_token")
    assert csrf_cookie is not None
    missing_csrf = await async_client.post("/auth/refresh")
    assert missing_csrf.status_code == 401
    cookie_res = await async_client.post(
        "/auth/refresh",
        headers={"X-CSRF-Token": csrf_cookie},
    )
    assert cookie_res.status_code == 200


@pytest.mark.asyncio
async def test_login_lockout_after_five_failed_attempts(
    async_client: AsyncClient,
) -> None:
    await async_client.post(
        "/auth/signup",
        json={
            "email": "lockout@example.com",
            "password": "ValidPassword123!",
            "full_name": "Lockout Test",
        },
    )

    for attempt in range(4):
        res = await async_client.post(
            "/auth/login",
            json={"email": "lockout@example.com", "password": f"WrongPass{attempt}!"},
        )
        assert res.status_code == 401
        assert "attempt(s) remaining" in res.json()["detail"]

    # 5th consecutive failed attempt locks the account -> 429
    fifth = await async_client.post(
        "/auth/login",
        json={"email": "lockout@example.com", "password": "WrongPassFinal!"},
    )
    assert fifth.status_code == 429

    # Subsequent attempt even with correct password remains blocked while locked
    blocked = await async_client.post(
        "/auth/login",
        json={"email": "lockout@example.com", "password": "ValidPassword123!"},
    )
    assert blocked.status_code == 429


@pytest.mark.asyncio
async def test_google_oauth_id_token_verification(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import httpx
    from sqlalchemy.ext.asyncio import (
        AsyncSession,
        async_sessionmaker,
        create_async_engine,
    )

    from app.auth.service import AuthService
    from app.database import Base

    client_id = "test-client-id.apps.googleusercontent.com"
    monkeypatch.setenv("GOOGLE_CLIENT_ID", client_id)
    get_settings.cache_clear()

    engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    session_factory = async_sessionmaker(
        bind=engine, class_=AsyncSession, expire_on_commit=False
    )

    def _token_ok(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "aud": "test-client-id.apps.googleusercontent.com",
                "email": "google.user@example.com",
                "email_verified": "true",
                "name": "Google User",
            },
        )

    async with (
        session_factory() as db,
        httpx.AsyncClient(transport=httpx.MockTransport(_token_ok)) as http,
    ):
        auth_res = await AuthService.login_with_google(
            db, "valid-google-id-token-payload-12345", http_client=http
        )
        assert auth_res.user.email == "google.user@example.com"
        assert auth_res.tokens.access_token

    def _token_bad_aud(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "aud": "wrong-client-id",
                "email": "x@example.com",
                "email_verified": "true",
            },
        )

    async with (
        session_factory() as db,
        httpx.AsyncClient(transport=httpx.MockTransport(_token_bad_aud)) as http,
    ):
        with pytest.raises(UnauthorizedError):
            await AuthService.login_with_google(
                db, "wrong-aud-google-id-token-12345", http_client=http
            )

    await engine.dispose()
