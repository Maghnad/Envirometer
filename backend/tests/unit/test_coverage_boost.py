from __future__ import annotations

import time
from collections import deque

import httpx
import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.aqi.client import OpenMeteoClient
from app.config import Settings, get_settings
from app.database import Base
from app.profiles.cities import _parse_google_geocode_hit, resolve_city_coordinates
from app.profiles.schemas import HouseholdProfileUpsert
from app.profiles.service import ProfileService
from app.shared.exceptions import NotFoundError
from app.shared.http_client import HttpRequestOptions, request_json
from app.shared.llm_client import LLMClient
from app.shared.security import (
    _LOGIN_LOCKOUTS,
    _evict_if_full,
    check_login_allowed,
)


def test_production_secret_validation_and_lockout_expiry() -> None:
    with pytest.raises(ValidationError):
        Settings(app_env="production")

    prod = Settings(
        app_env="production",
        jwt_secret="super-strong-unique-production-jwt-secret-key-64-chars-long!!",
    )
    assert prod.is_production is True

    # Expired lockout entry gets cleared automatically
    _LOGIN_LOCKOUTS["expired@example.com"] = time.monotonic() - 10.0
    check_login_allowed("expired@example.com")
    assert "expired@example.com" not in _LOGIN_LOCKOUTS

    # _evict_if_full handles empty store safely
    store: dict[str, deque[float]] = {}
    _evict_if_full(store, "a")


@pytest.mark.asyncio
async def test_google_error_fallbacks_and_shared_http_client(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("GOOGLE_MAPS_API_KEY", "test-gmaps")
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("LLM_API_KEY", "test-gemini")
    get_settings.cache_clear()

    def _fail_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="upstream down")

    async with httpx.AsyncClient(transport=httpx.MockTransport(_fail_handler)) as http:
        client = OpenMeteoClient(http_client=http)
        assert await client._fetch_google_current(28.6, 77.2) is None
        assert await LLMClient(http_client=http).embed_text("air quality") is None
        assert (
            _parse_google_geocode_hit({"results": [{"geometry": "bad"}]}, "Pune")
            is None
        )
        assert OpenMeteoClient._parse_google_current({"pollutants": "bad"}) is None
        assert (
            OpenMeteoClient._parse_google_current(
                {"pollutants": [{"code": "o3", "concentration": {"value": 12.0}}]}
            )
            is None
        )

    def _ok_json(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"ok": True})

    async with httpx.AsyncClient(transport=httpx.MockTransport(_ok_json)) as http:
        res = await request_json(
            "GET",
            "https://example.invalid/ping",
            HttpRequestOptions(http_client=http),
        )
        assert res["ok"] is True

    class _FakeOwnClient:
        def __init__(self, **_kwargs: object) -> None:
            pass

        async def __aenter__(self) -> _FakeOwnClient:
            return self

        async def __aexit__(self, *_args: object) -> None:
            return None

        async def request(self, *_args: object, **_kwargs: object) -> httpx.Response:
            return httpx.Response(
                200,
                json={"own": True},
                request=httpx.Request("GET", "https://example.invalid/ping"),
            )

    monkeypatch.setattr(httpx, "AsyncClient", _FakeOwnClient)
    own_res = await request_json("GET", "https://example.invalid/ping")
    assert own_res["own"] is True


@pytest.mark.asyncio
async def test_google_auth_route_and_profile_upsert_fresh_user(
    async_client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def _fake_request_json(
        _method: str,
        _url: str,
        _options: HttpRequestOptions | None = None,
    ) -> dict[str, object]:
        return {
            "email": "oauth.route@example.com",
            "email_verified": "true",
            "name": "OAuth Route User",
        }

    monkeypatch.setattr("app.auth.service.request_json", _fake_request_json)
    res = await async_client.post(
        "/auth/google",
        json={"id_token": "google-id-token-payload-string-over-20-chars"},
    )
    assert res.status_code == 200
    token = res.json()["tokens"]["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Upsert profile for a user who never hit GET /profiles/me before
    put_res = await async_client.put(
        "/profiles/me",
        json={
            "household_name": "Fresh Home",
            "city": "Jaipur",
            "family_size": 3,
        },
        headers=headers,
    )
    assert put_res.status_code == 200
    assert put_res.json()["city"] == "Jaipur"

    # Unknown city resolves cleanly to 404 NotFoundError via mocked Open-Meteo
    async def _empty_geo(
        _method: str,
        _url: str,
        _options: HttpRequestOptions | None = None,
    ) -> dict[str, object]:
        return {"results": []}

    monkeypatch.setattr("app.profiles.cities.request_json", _empty_geo)
    with pytest.raises(NotFoundError):
        await resolve_city_coordinates("NonExistentPlaceXYZ")

    # Direct DB session upsert test
    eng = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(bind=eng, class_=AsyncSession, expire_on_commit=False)
    async with factory() as db:
        from uuid import uuid4

        created = await ProfileService.upsert(
            db,
            uuid4(),
            HouseholdProfileUpsert(household_name="Direct Home", city="Mumbai"),
        )
        assert created.city == "Mumbai"
    await eng.dispose()
