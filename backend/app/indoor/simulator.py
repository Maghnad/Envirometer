"""Deterministic single-zone mass-balance model for indoor PM2.5 concentration."""

from __future__ import annotations

from app.indoor.schemas import (
    IncenseUsage,
    IndoorHack,
    IndoorSimulationRequest,
    PurifierLevel,
    WindowState,
)
from app.profiles.schemas import BudgetTier, CookingFuel

_WINDOW_ACH: dict[WindowState, float] = {
    WindowState.CLOSED: 0.45,
    WindowState.CRACKED: 1.2,
    WindowState.OPEN: 3.2,
}

_PURIFIER_CADR_RATE: dict[PurifierLevel, float] = {
    PurifierLevel.OFF: 0.0,
    PurifierLevel.LOW: 1.8,
    PurifierLevel.HIGH: 4.2,
}

_COOKING_SOURCE: dict[CookingFuel, float] = {
    CookingFuel.INDUCTION: 8.0,
    CookingFuel.PNG: 18.0,
    CookingFuel.LPG: 28.0,
    CookingFuel.KEROSENE: 95.0,
    CookingFuel.BIOMASS: 180.0,
}

_INCENSE_SOURCE: dict[IncenseUsage, float] = {
    IncenseUsage.NONE: 0.0,
    IncenseUsage.OCCASIONAL: 14.0,
    IncenseUsage.DAILY: 42.0,
}

_HACKS_CATALOG: tuple[IndoorHack, ...] = (
    IndoorHack(
        title="Seal window gaps & doors during morning/evening peaks",
        tier=BudgetTier.FREE,
        cost_inr=0,
        pm25_reduction_ugm3=26.0,
        explanation="Cuts winter smog infiltration air-change rate by ~60%.",
    ),
    IndoorHack(
        title="Run kitchen exhaust & damp-mop floors daily",
        tier=BudgetTier.FREE,
        cost_inr=0,
        pm25_reduction_ugm3=18.5,
        explanation="Captures cooking aerosols at source and cuts dust resuspension.",
    ),
    IndoorHack(
        title="Skip daily indoor incense/agarbatti during Very Poor AQI",
        tier=BudgetTier.FREE,
        cost_inr=0,
        pm25_reduction_ugm3=22.0,
        explanation="Eliminates enclosed sub-micron smoke spikes inside bedrooms.",
    ),
    IndoorHack(
        title="DIY box-fan MERV-13 filter + draft door sweep",
        tier=BudgetTier.UNDER_500,
        cost_inr=450,
        pm25_reduction_ugm3=38.0,
        explanation="Affordable particulate capture cutting fine dust in bedrooms.",
    ),
    IndoorHack(
        title="Activated-carbon & HEPA pre-filter window mesh",
        tier=BudgetTier.UNDER_500,
        cost_inr=480,
        pm25_reduction_ugm3=21.0,
        explanation="Reduces passive PM infiltration during daytime airing windows.",
    ),
    IndoorHack(
        title="True-HEPA H13 room air purifier (CADR >= 320 m³/h)",
        tier=BudgetTier.PREMIUM,
        cost_inr=8990,
        pm25_reduction_ugm3=68.0,
        explanation="Delivers 4+ clean air changes/hour in a standard sleeping room.",
    ),
)


_PENETRATION_FACTOR = 0.78
_NATURAL_DEPOSITION_RATE = 0.20
_EXHAUST_CAPTURE_MULTIPLIER = 0.45
_MIN_INDOOR_PM25 = 4.0
_MIN_VENT_LOSS = 0.1


def compute_indoor_pm25(
    outdoor_pm25: float,
    params: IndoorSimulationRequest,
) -> float:
    """Compute steady-state room PM2.5 (µg/m³) via mass balance."""
    ach = _WINDOW_ACH[params.window_state]
    purifier_rate = _PURIFIER_CADR_RATE[params.purifier_level]

    cooking_src = _COOKING_SOURCE[params.cooking_fuel]
    if params.exhaust_fan_on:
        cooking_src *= _EXHAUST_CAPTURE_MULTIPLIER
    incense_src = _INCENSE_SOURCE[params.incense_usage]

    total_gain = (
        (_PENETRATION_FACTOR * ach * outdoor_pm25) + cooking_src + incense_src
    )
    total_loss = ach + _NATURAL_DEPOSITION_RATE + purifier_rate
    steady_state = total_gain / max(total_loss, _MIN_VENT_LOSS)
    return round(max(_MIN_INDOOR_PM25, steady_state), 1)


def select_tiered_hacks(budget_tier: BudgetTier) -> list[IndoorHack]:
    """Return tiered hacks sorted with free & affordable interventions first."""
    tier_order = {
        BudgetTier.FREE: 0,
        BudgetTier.UNDER_500: 1,
        BudgetTier.PREMIUM: 2,
    }
    max_rank = tier_order[budget_tier]
    prioritized = [h for h in _HACKS_CATALOG if tier_order[h.tier] <= max_rank]
    remaining = [h for h in _HACKS_CATALOG if tier_order[h.tier] > max_rank]
    return [*prioritized, *remaining]
