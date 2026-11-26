from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import uuid4

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.aqi.schemas import HourlyForecastPoint
from app.auth.tokens import create_access_token
from app.config import get_settings
from app.database import Base
from app.profiles.models import HouseholdProfile
from app.routines.service import RoutineService
from app.routines.window_finder import (
    build_daily_slots,
    find_cleanest_ventilation_window,
)
from app.shared.llm_client import LLMClient
from app.shared.naqi import NAQIBand, classify_naqi_band, compute_composite_naqi


def test_naqi_extreme_clamp_and_nighttime_window_fallback() -> None:
    naqi, dominant, band = compute_composite_naqi(pm25=650.0, pm10=700.0)
    assert naqi == 500
    assert dominant == "PM2.5"
    assert band == NAQIBand.SEVERE

    night_base = datetime(2026, 11, 27, 21, 0, tzinfo=UTC)
    night_points = [
        HourlyForecastPoint(
            timestamp=night_base + timedelta(hours=offset),
            hour_label=f"{(21 + offset) % 24:02d}:00",
            pm25=95.0 + offset,
            pm10=140.0,
            no2=35.0,
            o3=28.0,
            naqi=218,
            dominant_pollutant="PM2.5",
            band=classify_naqi_band(218),
        )
        for offset in range(4)
    ]
    window = find_cleanest_ventilation_window(night_points)
    assert window.start_hour == "21:00"

    profile = HouseholdProfile(
        owner_id=uuid4(),
        household_name="Metro Couple",
        city="Bengaluru",
        latitude=12.9716,
        longitude=77.5946,
        family_size=2,
        has_kids=False,
        has_elderly=False,
        commute_mode="metro",
        commute_distance_km=10.0,
        cooking_fuel="induction",
        budget_tier="free",
    )
    slots = build_daily_slots(night_points, profile, window)
    assert slots[2].co2e_saved_kg == 0.0
    assert "Continue metro" in slots[2].recommendation


@pytest.mark.asyncio
async def test_api_edge_cases_auth_missing_user_profiles_and_aqi_queries(
    async_client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Token whose UUID no longer exists -> 401
    ghost_token = create_access_token(uuid4(), "ghost@example.com")
    ghost_res = await async_client.get(
        "/auth/me",
        headers={"Authorization": f"Bearer {ghost_token}"},
    )
    assert ghost_res.status_code == 401

    # Fresh user auto-seeds default profile via GET /profiles/me
    signup = await async_client.post(
        "/auth/signup",
        json={
            "email": "edgeuser@example.com",
            "password": "StrongPassword123!",
            "full_name": "Edge Case Home",
        },
    )
    assert signup.status_code == 201
    headers = {"Authorization": f"Bearer {signup.json()['tokens']['access_token']}"}

    prof = await async_client.get("/profiles/me", headers=headers)
    assert prof.status_code == 200
    assert prof.json()["city"] == "Delhi NCR"

    # AQI query with explicit preset city & invalid sanitized query -> 422
    mumbai_fc = await async_client.get("/aqi/forecast?city=Mumbai", headers=headers)
    assert mumbai_fc.status_code == 200
    assert mumbai_fc.json()["city"] == "Mumbai"

    bad_city = await async_client.get("/aqi/preview?city=%3Cb%3Ea%3C/b%3E")
    assert bad_city.status_code == 422

    labeled_pt = await async_client.get(
        "/aqi/point?lat=18.5204&lon=73.8567&label=Pune%20Station"
    )
    assert labeled_pt.status_code == 200
    assert labeled_pt.json()["city"] == "Pune Station"

    # Indoor explicit outdoor_pm25 override
    indoor_payload = {
        "outdoor_pm25": 220.0,
        "window_state": "closed",
        "purifier_level": "high",
    }
    indoor = await async_client.post(
        "/indoor/simulate",
        json=indoor_payload,
        headers=headers,
    )
    assert indoor.status_code == 200
    assert indoor.json()["outdoor_pm25"] == 220.0

    # RoutineService LLM summary branch with mocked Gemini response
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    monkeypatch.setenv("LLM_API_KEY", "test-gemini-key")
    get_settings.cache_clear()

    def _gemini_ok(_request: httpx.Request) -> httpx.Response:
        body = {"candidates": [{"content": {"parts": [{"text": "AI concise plan."}]}}]}
        return httpx.Response(200, json=body)

    eng = create_async_engine("sqlite+aiosqlite:///:memory:", future=True)
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(bind=eng, class_=AsyncSession, expire_on_commit=False)

    async with (
        factory() as db,
        httpx.AsyncClient(transport=httpx.MockTransport(_gemini_ok)) as http,
    ):
        plan = await RoutineService.generate_daily_plan(
            db, uuid4(), llm_client=LLMClient(http_client=http)
        )
        assert plan.narrative_summary == "AI concise plan."
    await eng.dispose()
