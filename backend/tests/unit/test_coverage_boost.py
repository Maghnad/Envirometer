from __future__ import annotations

import time
from collections import deque
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

import httpx
import pytest
from httpx import AsyncClient
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from starlette.requests import Request

from app.advisor.knowledge import (
    _GEMINI_CORPUS_CACHE,
    retrieve_relevant_guidance_async,
)
from app.aqi.client import OpenMeteoClient
from app.aqi.schemas import AQIForecastResponse
from app.aqi.service import (
    _FORECAST_CACHE,
    _MAX_CACHE_ENTRIES,
    _prune_cache,
)
from app.auth.service import AuthService, _validate_google_claims
from app.auth.tokens import create_refresh_token
from app.config import Settings, get_settings
from app.database import Base, get_db
from app.main import lifespan
from app.profiles.cities import (
    _parse_geocoding_hit,
    _parse_google_geocode_hit,
    _try_google_geocode,
    resolve_city_coordinates,
)
from app.profiles.schemas import HouseholdProfileUpsert
from app.profiles.service import ProfileService
from app.shared.exceptions import NotFoundError, UnauthorizedError
from app.shared.http_client import HttpRequestOptions, request_json
from app.shared.llm_client import LLMClient
from app.shared.naqi import NAQIBand
from app.shared.security import (
    _FAILED_LOGINS,
    _LOGIN_LOCKOUTS,
    _MAX_RATE_BUCKETS,
    _RATE_BUCKETS,
    _evict_if_full,
    check_login_allowed,
    rate_limit,
    record_failed_login,
    reset_rate_limits,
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
        created = await ProfileService.upsert(
            db,
            uuid4(),
            HouseholdProfileUpsert(household_name="Direct Home", city="Mumbai"),
        )
        assert created.city == "Mumbai"
        # Same city preserves explicit lat/lon override
        updated = await ProfileService.upsert(
            db,
            created.owner_id,
            HouseholdProfileUpsert(
                household_name="Direct Home",
                city="Mumbai",
                latitude=19.1,
                longitude=72.9,
            ),
        )
        assert updated.latitude == 19.1
    await eng.dispose()


@pytest.mark.asyncio
async def test_config_and_security_additional_branches(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert Settings(cors_origins=["http://a.test"]).cors_origins == ["http://a.test"]
    json_cors = Settings(cors_origins='["http://a.test", "http://b.test"]')
    assert json_cors.cors_origins == ["http://a.test", "http://b.test"]
    with pytest.raises(ValidationError):
        Settings(app_env="production", jwt_secret="short-secret")

    reset_rate_limits()
    store: dict[str, deque[float]] = {
        f"k{i}": deque([1.0]) for i in range(_MAX_RATE_BUCKETS)
    }
    _evict_if_full(store, "new-key")
    assert "k0" not in store

    _FAILED_LOGINS["stale@example.com"] = deque([time.monotonic() - 400.0])
    assert record_failed_login("stale@example.com") == 4

    monkeypatch.setenv("APP_ENV", "development")
    get_settings.cache_clear()
    _RATE_BUCKETS["exp:127.0.0.1"] = deque([time.monotonic() - 120.0])
    limiter = rate_limit(max_requests=1, window_seconds=60, scope="exp")
    await limiter(Request({"type": "http", "client": ("127.0.0.1", 1), "headers": []}))
    monkeypatch.setenv("APP_ENV", "test")
    get_settings.cache_clear()


@pytest.mark.asyncio
async def test_aqi_client_cache_and_city_edge_cases(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    parsed_google = OpenMeteoClient._parse_google_current(
        {"pollutants": ["skip-me", {"code": "pm25", "concentration": {"value": 51.2}}]}
    )
    assert parsed_google is not None and parsed_google["pm25"] == 51.2

    fallback_row = {
        "timestamp": datetime.now(UTC),
        "pm25": 40.0,
        "pm10": 60.0,
        "no2": 30.0,
        "o3": 25.0,
    }
    assert OpenMeteoClient._parse_current_reading({}, fallback_row) == fallback_row
    start_idx = OpenMeteoClient._find_start_index(
        ["2026-11-26T01:00"], "2026-11-27T01:00"
    )
    assert start_idx == 0
    rows = OpenMeteoClient._parse_open_meteo(
        {"hourly": {"time": ["2026-11-27T00:00"], "pm2_5": [None]}}
    )
    assert rows == []

    now = time.monotonic()
    _FORECAST_CACHE.clear()
    sample_fc = AQIForecastResponse(
        city="Test",
        latitude=0.0,
        longitude=0.0,
        source="open_meteo",
        fetched_at=datetime.now(UTC),
        current_naqi=50,
        current_band=NAQIBand.GOOD,
        dominant_pollutant="PM2.5",
        current_pm25=30.0,
        current_pm10=45.0,
        health_advisory="Clean.",
        hourly=[],
    )
    for i in range(_MAX_CACHE_ENTRIES):
        _FORECAST_CACHE[(f"c{i}", float(i), 0.0)] = (now, sample_fc)
    _prune_cache(now)
    assert len(_FORECAST_CACHE) < _MAX_CACHE_ENTRIES

    assert _parse_geocoding_hit({"results": ["bad-hit"]}) is None
    assert _parse_geocoding_hit({"results": [{"name": "X"}]}) is None
    bad_gmap = {"results": [{"geometry": {"location": {}}}]}
    assert _parse_google_geocode_hit(bad_gmap, "X") is None
    monkeypatch.setenv("GOOGLE_MAPS_API_KEY", "")
    get_settings.cache_clear()
    assert await _try_google_geocode("Pune", None) is None

    _GEMINI_CORPUS_CACHE.clear()
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("LLM_API_KEY", "test-key")
    get_settings.cache_clear()
    calls = {"count": 0}

    def _partial_embed(_req: httpx.Request) -> httpx.Response:
        calls["count"] += 1
        if calls["count"] == 1:
            return httpx.Response(200, json={"embedding": {"values": [1.0, 0.0]}})
        return httpx.Response(500, text="corpus embed failed")

    transport = httpx.MockTransport(_partial_embed)
    async with httpx.AsyncClient(transport=transport) as http:
        res = await retrieve_relevant_guidance_async("toddler outside", LLMClient(http))
        assert res.topic == "children_elderly"


@pytest.mark.asyncio
async def test_auth_tokens_oauth_errors_and_db_lifecycle(
    async_client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Refresh token rejected when sent as Bearer access token
    refresh_tok = create_refresh_token(uuid4())
    me_res = await async_client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {refresh_tok}"},
    )
    assert me_res.status_code == 401

    # Default /aqi/forecast without ?city= resolves profile city cleanly
    demo_res = await async_client.post("/auth/demo")
    assert demo_res.status_code == 200
    demo_res_2 = await async_client.post("/auth/demo")
    assert demo_res_2.status_code == 200
    hdrs = {"Authorization": f"Bearer {demo_res.json()['tokens']['access_token']}"}
    default_fc = await async_client.get("/aqi/forecast", headers=hdrs)
    assert default_fc.status_code == 200
    assert default_fc.json()["city"] == "Delhi NCR"

    eng = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(bind=eng, class_=AsyncSession, expire_on_commit=False)

    async with factory() as db:
        with pytest.raises(UnauthorizedError):
            await AuthService.refresh(db, refresh_tok)

        def _net_err(_req: httpx.Request) -> httpx.Response:
            raise httpx.ConnectError("down")

        async with httpx.AsyncClient(transport=httpx.MockTransport(_net_err)) as http:
            with pytest.raises(UnauthorizedError):
                await AuthService.login_with_google(db, "tok-" * 8, http_client=http)

        for bad_claims in (
            {
                "iss": "https://evil.example",
                "email_verified": "true",
                "email": "a@b.com",
            },
            {"email_verified": "false", "email": "a@b.com"},
            {"email_verified": "true", "email": ""},
        ):
            def _make_stub(payload: dict[str, object]):
                async def _bad_claims(
                    _m: str, _u: str, _o: object = None
                ) -> dict[str, object]:
                    return payload

                return _bad_claims

            monkeypatch.setattr("app.auth.service.request_json", _make_stub(bad_claims))
            with pytest.raises(UnauthorizedError):
                await AuthService.login_with_google(db, "tok-" * 8)

    await eng.dispose()


@pytest.mark.asyncio
async def test_lifespan_and_get_db_lifecycle(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app import database
    from app import main as main_mod

    test_db_url = f"sqlite+aiosqlite:///{tmp_path}/lifespan_test.db"
    isolated_engine = database.build_engine(test_db_url)
    isolated_session = async_sessionmaker(
        bind=isolated_engine, class_=AsyncSession, expire_on_commit=False
    )
    monkeypatch.setattr(database, "engine", isolated_engine)
    monkeypatch.setattr(database, "AsyncSessionLocal", isolated_session)

    async with lifespan(main_mod.app):
        gen = get_db()
        session = await gen.__anext__()
        assert session is not None
        with pytest.raises(StopAsyncIteration):
            await gen.__anext__()
    gen_err = get_db()
    await gen_err.__anext__()
    with pytest.raises(RuntimeError):
        await gen_err.athrow(RuntimeError("rollback check"))
    await isolated_engine.dispose()


@pytest.mark.asyncio
async def test_unhandled_error_and_logout_csrf_guard(
    async_client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from fastapi import Response
    from httpx import ASGITransport

    from app.main import create_app

    await async_client.post("/auth/demo")
    bad_logout = await async_client.post("/auth/logout")
    assert bad_logout.status_code == 401

    monkeypatch.setenv("GOOGLE_MAPS_API_KEY", "gmaps-key")
    get_settings.cache_clear()

    def _geo_fail(_req: httpx.Request) -> httpx.Response:
        return httpx.Response(503, text="unavailable")

    async with httpx.AsyncClient(transport=httpx.MockTransport(_geo_fail)) as http:
        assert await _try_google_geocode("Pune", http) is None

    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("JWT_SECRET", "prod-secret-minimum-32-characters-long!!")
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "")
    get_settings.cache_clear()
    with pytest.raises(UnauthorizedError):
        _validate_google_claims({"email_verified": "true", "email": "a@b.com"})

    app_err = create_app()

    @app_err.get("/boom")
    async def _boom() -> None:
        raise RuntimeError("sensitive trace detail")

    @app_err.get("/leaky-header")
    async def _leaky() -> Response:
        return Response(content="ok", headers={"server": "secret-srv"})

    transport = ASGITransport(app=app_err, raise_app_exceptions=False)
    async with AsyncClient(transport=transport, base_url="http://test") as err_client:
        res = await err_client.get("/boom")
        assert res.status_code == 500
        assert res.json() == {"detail": "Internal server error."}
        clean_res = await err_client.get("/leaky-header")
        assert "server" not in clean_res.headers
