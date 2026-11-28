"""Deterministic emission factor calculator for commute and cooking swaps."""

from __future__ import annotations

from dataclasses import dataclass

from app.profiles.schemas import CommuteMode, CookingFuel
from app.shared.naqi import classify_naqi_band, compute_naqi_from_pm25
from app.swaps.schemas import SwapComparisonRequest, SwapOptionImpact


@dataclass(frozen=True, slots=True)
class CommuteProfile:
    """Emission, rupee cost, and personal inhalation exposure factors."""

    co2e_kg_per_km: float
    cost_inr_per_km: float
    exposure_multiplier: float


@dataclass(frozen=True, slots=True)
class CookingProfile:
    """Daily household cooking CO2e, indoor PM2.5 spike, and daily cost."""

    co2e_kg_per_day: float
    indoor_pm25_delta: float
    cost_inr_per_day: float


COMMUTE_FACTORS: dict[CommuteMode, CommuteProfile] = {
    CommuteMode.CAR_PETROL: CommuteProfile(0.192, 8.5, 1.15),
    CommuteMode.CAR_DIESEL: CommuteProfile(0.171, 7.2, 1.20),
    CommuteMode.TWO_WHEELER: CommuteProfile(0.072, 3.2, 1.45),
    CommuteMode.BUS: CommuteProfile(0.048, 2.0, 1.10),
    CommuteMode.METRO: CommuteProfile(0.028, 2.2, 0.55),
    CommuteMode.CYCLE: CommuteProfile(0.0, 0.0, 1.25),
    CommuteMode.WALK: CommuteProfile(0.0, 0.0, 1.05),
}

COOKING_FACTORS: dict[CookingFuel, CookingProfile] = {
    CookingFuel.BIOMASS: CookingProfile(6.4, 145.0, 18.0),
    CookingFuel.KEROSENE: CookingProfile(3.8, 76.0, 42.0),
    CookingFuel.LPG: CookingProfile(2.3, 24.0, 36.0),
    CookingFuel.PNG: CookingProfile(1.8, 14.0, 29.0),
    CookingFuel.INDUCTION: CookingProfile(0.9, 5.0, 24.0),
}


_COMMUTE_DAYS_PER_YEAR = 260.0
_COMMUTE_DAYS_PER_MONTH = 22.0
_COOKING_DAYS_PER_YEAR = 365.0
_COOKING_DAYS_PER_MONTH = 30.0


def compute_commute_swap(
    request: SwapComparisonRequest,
    outdoor_pm25: float,
) -> SwapOptionImpact:
    """Calculate annual CO2e, exposure µg/m³, and INR savings from transit swap."""
    cur = COMMUTE_FACTORS[request.current_commute]
    tgt = COMMUTE_FACTORS[request.target_commute]

    co2_day = round(
        (cur.co2e_kg_per_km - tgt.co2e_kg_per_km) * request.daily_distance_km, 2
    )
    co2_year = round(co2_day * _COMMUTE_DAYS_PER_YEAR, 1)
    pm25_cur = outdoor_pm25 * cur.exposure_multiplier
    pm25_tgt = outdoor_pm25 * tgt.exposure_multiplier
    pm25_avoided = round(max(0.0, pm25_cur - pm25_tgt), 1)
    cost_delta_per_km = tgt.cost_inr_per_km - cur.cost_inr_per_km
    cost_month = round(
        cost_delta_per_km * request.daily_distance_km * _COMMUTE_DAYS_PER_MONTH,
        0,
    )
    projected_naqi = compute_naqi_from_pm25(pm25_tgt)

    return SwapOptionImpact(
        category="commute",
        from_option=request.current_commute.value,
        to_option=request.target_commute.value,
        co2e_saved_kg_per_day=co2_day,
        co2e_saved_kg_per_year=co2_year,
        pm25_avoided_ugm3=pm25_avoided,
        monthly_cost_delta_inr=cost_month,
        projected_naqi_impact=projected_naqi,
        naqi_band=classify_naqi_band(projected_naqi),
    )


def compute_cooking_swap(request: SwapComparisonRequest) -> SwapOptionImpact:
    """Calculate indoor PM2.5 reduction, CO2e saved, and monthly rupee delta."""
    cur = COOKING_FACTORS[request.current_cooking]
    tgt = COOKING_FACTORS[request.target_cooking]

    co2_day = round(cur.co2e_kg_per_day - tgt.co2e_kg_per_day, 2)
    co2_year = round(co2_day * _COOKING_DAYS_PER_YEAR, 1)
    pm25_avoided = round(max(0.0, cur.indoor_pm25_delta - tgt.indoor_pm25_delta), 1)
    cost_month = round(
        (tgt.cost_inr_per_day - cur.cost_inr_per_day) * _COOKING_DAYS_PER_MONTH, 0
    )
    projected_naqi = compute_naqi_from_pm25(tgt.indoor_pm25_delta)

    return SwapOptionImpact(
        category="cooking",
        from_option=request.current_cooking.value,
        to_option=request.target_cooking.value,
        co2e_saved_kg_per_day=co2_day,
        co2e_saved_kg_per_year=co2_year,
        pm25_avoided_ugm3=pm25_avoided,
        monthly_cost_delta_inr=cost_month,
        projected_naqi_impact=projected_naqi,
        naqi_band=classify_naqi_band(projected_naqi),
    )
