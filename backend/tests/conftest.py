"""Pytest configuration and isolated async FastAPI test fixtures."""

from __future__ import annotations

import math
import os
from collections.abc import AsyncGenerator
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

os.environ["APP_ENV"] = "test"
os.environ["LLM_API_KEY"] = ""
os.environ["GOOGLE_MAPS_API_KEY"] = ""

from app.aqi.client import OpenMeteoClient
from app.aqi.service import clear_forecast_cache
from app.config import get_settings
from app.database import Base, get_db
from app.main import create_app
from app.shared.security import reset_rate_limits

_ORIG_OPEN_METEO_REQUEST_JSON = OpenMeteoClient._request_json


def _build_test_open_meteo_payload(latitude: float) -> dict[str, Any]:
    """Generate location-dependent Open-Meteo-shaped JSON for offline tests."""
    # Vary baseline by latitude so northern vs southern cities produce distinct series.
    base_pm25 = max(35.0, min(190.0, 20.0 + abs(latitude) * 5.2))
    start = datetime(2026, 11, 27, 0, 0, tzinfo=UTC)
    times: list[str] = []
    pm25_vals: list[float] = []
    pm10_vals: list[float] = []
    no2_vals: list[float] = []
    o3_vals: list[float] = []

    for offset in range(72):
        ts = start + timedelta(hours=offset)
        hour = ts.hour
        diurnal = 0.25 * math.cos((hour - 6) * math.pi / 8)
        dip = -0.32 * math.exp(-((hour - 14.5) ** 2) / 7.5)
        pm25 = max(15.0, round(base_pm25 * (1.0 + diurnal + dip), 1))
        times.append(ts.strftime("%Y-%m-%dT%H:00"))
        pm25_vals.append(pm25)
        pm10_vals.append(round(pm25 * 1.45, 1))
        no2_vals.append(round(32.0 + 14.0 * max(0.0, math.sin(hour * math.pi / 12)), 1))
        o3_vals.append(round(30.0 + 28.0 * math.exp(-((hour - 14) ** 2) / 10.0), 1))

    return {
        "current": {
            "time": times[8],
            "pm2_5": pm25_vals[8],
            "pm10": pm10_vals[8],
            "nitrogen_dioxide": no2_vals[8],
            "ozone": o3_vals[8],
        },
        "hourly": {
            "time": times,
            "pm2_5": pm25_vals,
            "pm10": pm10_vals,
            "nitrogen_dioxide": no2_vals,
            "ozone": o3_vals,
        },
    }


@pytest.fixture(autouse=True)
def _reset_settings_and_limits(monkeypatch: pytest.MonkeyPatch) -> None:
    """Clear caches/limits and stub external Open-Meteo HTTP calls offline."""
    get_settings.cache_clear()
    clear_forecast_cache()
    reset_rate_limits()

    async def _fake_request_json(
        self: OpenMeteoClient,
        params: dict[str, str],
    ) -> dict[str, Any]:
        if self._http_client is not None:
            return await _ORIG_OPEN_METEO_REQUEST_JSON(self, params)
        lat = float(params.get("latitude", "28.6139"))
        return _build_test_open_meteo_payload(lat)

    monkeypatch.setattr(OpenMeteoClient, "_request_json", _fake_request_json)


@pytest.fixture
async def async_client() -> AsyncGenerator[AsyncClient, None]:
    """Provide an HTTPX AsyncClient wired to an isolated in-memory SQLite DB."""
    test_engine = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    session_factory = async_sessionmaker(
        bind=test_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )

    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    app = create_app()

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_factory() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    app.dependency_overrides[get_db] = _override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as client:
        yield client

    await test_engine.dispose()
