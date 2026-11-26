"""Service coordinating live outdoor AQI with room-level indoor simulation."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.aqi.service import AQIService
from app.indoor.schemas import (
    IndoorSimulationRequest,
    IndoorSimulationResponse,
    PurifierLevel,
    WindowState,
)
from app.indoor.simulator import compute_indoor_pm25, select_tiered_hacks
from app.profiles.models import HouseholdProfile
from app.profiles.schemas import BudgetTier
from app.profiles.service import ProfileService
from app.shared.naqi import classify_naqi_band, compute_naqi_from_pm25


class IndoorService:
    """Run deterministic indoor air simulations for authenticated households."""

    @classmethod
    async def simulate(
        cls,
        db: AsyncSession,
        owner_id: UUID,
        payload: IndoorSimulationRequest,
        profile: HouseholdProfile | None = None,
    ) -> IndoorSimulationResponse:
        """Compute baseline vs mitigated indoor PM2.5, NAQI band, and hacks."""
        resolved_profile = profile or await ProfileService.get_or_create_default(
            db, owner_id
        )
        forecast = await AQIService.get_forecast(
            resolved_profile.city,
            resolved_profile.latitude,
            resolved_profile.longitude,
        )

        outdoor_pm25 = (
            payload.outdoor_pm25
            if payload.outdoor_pm25 is not None
            else forecast.current_pm25
        )
        baseline_req = IndoorSimulationRequest(
            outdoor_pm25=outdoor_pm25,
            window_state=WindowState.OPEN,
            purifier_level=PurifierLevel.OFF,
            cooking_fuel=payload.cooking_fuel,
            incense_usage=payload.incense_usage,
            exhaust_fan_on=False,
        )
        baseline_pm25 = compute_indoor_pm25(outdoor_pm25, baseline_req)
        projected_pm25 = compute_indoor_pm25(outdoor_pm25, payload)
        projected_naqi = compute_naqi_from_pm25(projected_pm25)

        return IndoorSimulationResponse(
            city=resolved_profile.city,
            outdoor_pm25=outdoor_pm25,
            outdoor_naqi=compute_naqi_from_pm25(outdoor_pm25),
            baseline_indoor_pm25=baseline_pm25,
            projected_indoor_pm25=projected_pm25,
            projected_indoor_naqi=projected_naqi,
            naqi_band=classify_naqi_band(projected_naqi),
            pm25_avoided_ugm3=round(max(0.0, baseline_pm25 - projected_pm25), 1),
            hacks=select_tiered_hacks(BudgetTier(resolved_profile.budget_tier)),
        )
