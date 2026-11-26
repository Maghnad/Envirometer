"""Service combining profile context and live AQI with emission swap telemetry."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.aqi.service import AQIService
from app.profiles.models import HouseholdProfile
from app.profiles.service import ProfileService
from app.swaps.calculator import compute_commute_swap, compute_cooking_swap
from app.swaps.schemas import SwapComparisonRequest, SwapComparisonResponse


class SwapService:
    """Evaluate sustainable commute and cooking transitions for a household."""

    @classmethod
    async def compare(
        cls,
        db: AsyncSession,
        owner_id: UUID,
        payload: SwapComparisonRequest,
        profile: HouseholdProfile | None = None,
    ) -> SwapComparisonResponse:
        """Compute quantified CO2e, PM2.5, NAQI, and INR impact per swap."""
        resolved_profile = profile or await ProfileService.get_or_create_default(
            db, owner_id
        )
        forecast = await AQIService.get_forecast(
            resolved_profile.city,
            resolved_profile.latitude,
            resolved_profile.longitude,
        )

        commute_swap = compute_commute_swap(payload, forecast.current_pm25)
        cooking_swap = compute_cooking_swap(payload)
        swaps = [commute_swap, cooking_swap]

        return SwapComparisonResponse(
            city=resolved_profile.city,
            baseline_outdoor_pm25=forecast.current_pm25,
            swaps=swaps,
            total_co2e_saved_kg_per_year=round(
                sum(item.co2e_saved_kg_per_year for item in swaps), 1
            ),
            total_pm25_avoided_ugm3=round(
                sum(item.pm25_avoided_ugm3 for item in swaps), 1
            ),
            total_monthly_cost_delta_inr=round(
                sum(item.monthly_cost_delta_inr for item in swaps), 0
            ),
        )
