from __future__ import annotations

from uuid import uuid4

import httpx
import pytest
from httpx import AsyncClient
from pydantic import ValidationError

from app.aqi.service import AQIService, ForecastQueryOptions
from app.auth.schemas import SignupRequest
from app.indoor.schemas import (
    IncenseUsage,
    IndoorSimulationRequest,
    PurifierLevel,
    WindowState,
)
from app.indoor.simulator import compute_indoor_pm25
from app.profiles.schemas import CommuteMode, CookingFuel, HouseholdProfileUpsert
from app.shared.naqi import NAQIBand, compute_composite_naqi
from app.swaps.calculator import compute_commute_swap, compute_cooking_swap
from app.swaps.schemas import SwapComparisonRequest


@pytest.mark.parametrize(
    ("concentrations", "expected_dom", "expected_band"),
    [
        ((20.0, 30.0, 20.0, 20.0), "PM2.5", NAQIBand.GOOD),
        ((25.0, 90.0, 20.0, 20.0), "PM10", NAQIBand.SATISFACTORY),
        ((20.0, 40.0, 150.0, 20.0), "NO2", NAQIBand.MODERATE),
        ((20.0, 40.0, 20.0, 190.0), "O3", NAQIBand.POOR),
        ((160.0, 120.0, 30.0, 30.0), "PM2.5", NAQIBand.VERY_POOR),
        ((300.0, 120.0, 30.0, 30.0), "PM2.5", NAQIBand.SEVERE),
    ],
)
def test_naqi_composite_dominant_pollutant_across_all_bands(
    concentrations: tuple[float, float, float, float],
    expected_dom: str,
    expected_band: NAQIBand,
) -> None:
    pm25, pm10, no2, o3 = concentrations
    naqi, dominant, band = compute_composite_naqi(pm25=pm25, pm10=pm10, no2=no2, o3=o3)
    assert dominant == expected_dom
    assert band == expected_band
    assert 0 <= naqi <= 500


@pytest.mark.parametrize("window_state", list(WindowState))
@pytest.mark.parametrize("purifier_level", list(PurifierLevel))
@pytest.mark.parametrize("cooking_fuel", list(CookingFuel))
def test_indoor_mass_balance_all_state_combinations(
    window_state: WindowState,
    purifier_level: PurifierLevel,
    cooking_fuel: CookingFuel,
) -> None:
    req = IndoorSimulationRequest(
        window_state=window_state,
        purifier_level=purifier_level,
        cooking_fuel=cooking_fuel,
        incense_usage=IncenseUsage.OCCASIONAL,
        exhaust_fan_on=True,
    )
    pm25 = compute_indoor_pm25(150.0, req)
    assert pm25 >= 4.0


@pytest.mark.parametrize("current_commute", list(CommuteMode))
@pytest.mark.parametrize("target_commute", [CommuteMode.METRO, CommuteMode.CYCLE])
def test_commute_and_cooking_swap_matrix(
    current_commute: CommuteMode,
    target_commute: CommuteMode,
) -> None:
    req = SwapComparisonRequest(
        current_commute=current_commute,
        target_commute=target_commute,
        daily_distance_km=12.0,
        current_cooking=CookingFuel.BIOMASS,
        target_cooking=CookingFuel.INDUCTION,
    )
    commute = compute_commute_swap(req, outdoor_pm25=140.0)
    cooking = compute_cooking_swap(req)
    assert commute.pm25_avoided_ugm3 >= 0.0
    assert cooking.co2e_saved_kg_per_year > 0.0
    assert cooking.pm25_avoided_ugm3 == 140.0


def test_schema_xss_and_bound_rejections() -> None:
    with pytest.raises(ValidationError):
        SignupRequest(email="a@b.com", password="short", full_name="Valid Name")
    with pytest.raises(ValidationError):
        SignupRequest(email="a@b.com", password="StrongPassword1!", full_name="<b></b>")

    cleaned = HouseholdProfileUpsert(
        household_name="<script>alert(1)</script>Clean Home",
        city="<i>Delhi NCR</i>",
        family_size=4,
    )
    assert cleaned.household_name == "alert(1)Clean Home"
    assert cleaned.city == "Delhi NCR"

    with pytest.raises(ValidationError):
        HouseholdProfileUpsert(household_name="Ok", city="Delhi", family_size=25)


@pytest.mark.asyncio
async def test_india_map_partial_upstream_failure_and_point_validation(
    async_client: AsyncClient,
) -> None:
    call_count = {"n": 0}

    def _flaky_map(_request: httpx.Request) -> httpx.Response:
        call_count["n"] += 1
        if call_count["n"] == 1:
            return httpx.Response(503, text="flaky single city")
        return httpx.Response(
            200,
            json={
                "current": {"time": "2026-11-27T01:00", "pm2_5": 64.0},
                "hourly": {
                    "time": ["2026-11-27T01:00", "2026-11-27T02:00"],
                    "pm2_5": [64.0, 58.0],
                },
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(_flaky_map)) as http:
        res = await AQIService.get_india_map(
            options=ForecastQueryOptions(http_client=http)
        )
        assert len(res.cities) >= 35

    bad_coords = await async_client.get("/aqi/point?lat=99.0&lon=77.0")
    assert bad_coords.status_code == 422

    # Unauthenticated private endpoints must return 401
    for method, route in (
        ("GET", "/profiles/me"),
        ("GET", "/routines/daily-plan"),
        ("POST", "/indoor/simulate"),
        ("POST", "/swaps/compare"),
        ("POST", "/simulator/what-if"),
        ("POST", "/advisor/chat"),
    ):
        resp = await async_client.request(method, route)
        assert resp.status_code == 401, f"Expected 401 for {route} ({uuid4()})"
