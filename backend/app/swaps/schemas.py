"""Pydantic models for sustainable commute and cooking swap telemetry."""

from __future__ import annotations

from pydantic import BaseModel, Field

from app.profiles.schemas import CommuteMode, CookingFuel
from app.shared.naqi import NAQIBand


class SwapComparisonRequest(BaseModel):
    """Current vs candidate commute and cooking configuration."""

    current_commute: CommuteMode = CommuteMode.CAR_PETROL
    target_commute: CommuteMode = CommuteMode.METRO
    daily_distance_km: float = Field(default=16.0, ge=0.0, le=200.0)
    current_cooking: CookingFuel = CookingFuel.LPG
    target_cooking: CookingFuel = CookingFuel.INDUCTION


class SwapOptionImpact(BaseModel):
    """Quantified carbon, PM2.5, and rupee delta for a single lifestyle swap."""

    category: str
    from_option: str
    to_option: str
    co2e_saved_kg_per_day: float
    co2e_saved_kg_per_year: float
    pm25_avoided_ugm3: float
    monthly_cost_delta_inr: float
    projected_naqi_impact: int
    naqi_band: NAQIBand


class SwapComparisonResponse(BaseModel):
    """Combined swap impacts for commute and cooking transitions."""

    city: str
    baseline_outdoor_pm25: float
    swaps: list[SwapOptionImpact]
    total_co2e_saved_kg_per_year: float
    total_pm25_avoided_ugm3: float
    total_monthly_cost_delta_inr: float
