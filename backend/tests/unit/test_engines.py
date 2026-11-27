"""Unit tests for deterministic NAQI, window finder, indoor, and swap engines."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

from app.advisor.knowledge import retrieve_relevant_guidance
from app.aqi.schemas import HourlyForecastPoint
from app.indoor.schemas import (
    IncenseUsage,
    IndoorSimulationRequest,
    PurifierLevel,
    WindowState,
)
from app.indoor.simulator import compute_indoor_pm25, select_tiered_hacks
from app.profiles.models import HouseholdProfile
from app.profiles.schemas import BudgetTier, CommuteMode, CookingFuel
from app.routines.window_finder import (
    build_daily_slots,
    find_cleanest_ventilation_window,
)
from app.shared.naqi import (
    NAQIBand,
    classify_naqi_band,
    compute_composite_naqi,
    compute_naqi_from_pm25,
)
from app.swaps.calculator import compute_commute_swap, compute_cooking_swap
from app.swaps.schemas import SwapComparisonRequest


def test_naqi_breakpoints_and_bands() -> None:
    assert compute_naqi_from_pm25(15.0) == 25
    assert compute_naqi_from_pm25(60.0) == 100
    assert compute_naqi_from_pm25(250.0) == 400
    assert classify_naqi_band(45) == NAQIBand.GOOD
    assert classify_naqi_band(180) == NAQIBand.MODERATE
    assert classify_naqi_band(340) == NAQIBand.VERY_POOR
    assert classify_naqi_band(430) == NAQIBand.SEVERE

    naqi, dominant, band = compute_composite_naqi(pm25=180.0, pm10=210.0, no2=40.0)
    assert dominant == "PM2.5"
    assert naqi > 300
    assert band == NAQIBand.VERY_POOR


def test_cleanest_window_finder_selects_afternoon_trough() -> None:
    base = datetime(2026, 11, 26, 0, 0, tzinfo=UTC)
    hourly: list[HourlyForecastPoint] = []
    for hour in range(24):
        pm25 = 55.0 if hour in (13, 14) else 190.0
        naqi = compute_naqi_from_pm25(pm25)
        hourly.append(
            HourlyForecastPoint(
                timestamp=base + timedelta(hours=hour),
                hour_label=f"{hour:02d}:00",
                pm25=pm25,
                pm10=pm25 * 1.4,
                no2=35.0,
                o3=30.0,
                naqi=naqi,
                dominant_pollutant="PM2.5",
                band=classify_naqi_band(naqi),
            )
        )

    window = find_cleanest_ventilation_window(hourly)
    assert window.start_hour == "13:00"
    assert window.end_hour == "15:00"
    assert window.avg_pm25 == 55.0
    assert window.pm25_avoided_vs_peak_ugm3 == 135.0

    profile = HouseholdProfile(
        owner_id=UUID("00000000-0000-0000-0000-000000000001"),
        household_name="Test Home",
        city="Delhi NCR",
        latitude=28.61,
        longitude=77.20,
        family_size=4,
        has_kids=True,
        has_elderly=True,
        commute_mode="car_petrol",
        commute_distance_km=20.0,
        cooking_fuel="lpg",
        budget_tier="under_500",
    )
    slots = build_daily_slots(hourly, profile, window)
    assert len(slots) == 4
    assert slots[2].co2e_saved_kg > 0


def test_indoor_mass_balance_physics() -> None:
    unmitigated = compute_indoor_pm25(
        200.0,
        IndoorSimulationRequest(
            window_state=WindowState.OPEN,
            purifier_level=PurifierLevel.OFF,
            cooking_fuel=CookingFuel.BIOMASS,
            incense_usage=IncenseUsage.DAILY,
            exhaust_fan_on=False,
        ),
    )
    mitigated = compute_indoor_pm25(
        200.0,
        IndoorSimulationRequest(
            window_state=WindowState.CLOSED,
            purifier_level=PurifierLevel.HIGH,
            cooking_fuel=CookingFuel.INDUCTION,
            incense_usage=IncenseUsage.NONE,
            exhaust_fan_on=True,
        ),
    )
    assert mitigated < unmitigated * 0.35

    hacks = select_tiered_hacks(BudgetTier.FREE)
    assert hacks[0].cost_inr == 0


def test_emission_swap_calculator_and_rag() -> None:
    req = SwapComparisonRequest(
        current_commute=CommuteMode.CAR_PETROL,
        target_commute=CommuteMode.METRO,
        daily_distance_km=20.0,
        current_cooking=CookingFuel.BIOMASS,
        target_cooking=CookingFuel.INDUCTION,
    )
    commute = compute_commute_swap(req, outdoor_pm25=180.0)
    cooking = compute_cooking_swap(req)
    assert commute.co2e_saved_kg_per_year > 800
    assert commute.pm25_avoided_ugm3 > 100
    assert commute.monthly_cost_delta_inr < 0
    assert cooking.pm25_avoided_ugm3 == 140.0

    guidance = retrieve_relevant_guidance("Is it safe for my toddler outside?")
    assert guidance.topic == "children_elderly"
