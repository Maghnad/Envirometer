"""Service computing simultaneous indoor and lifestyle swap What-If ripples."""

from __future__ import annotations

import asyncio
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.aqi.service import AQIService
from app.indoor.schemas import IndoorSimulationRequest
from app.indoor.service import IndoorService
from app.profiles.schemas import CommuteMode, CookingFuel
from app.profiles.service import ProfileService
from app.shared.naqi import compute_naqi_from_pm25
from app.simulator.schemas import WhatIfRequest, WhatIfResponse
from app.swaps.schemas import SwapComparisonRequest
from app.swaps.service import SwapService


class SimulatorService:
    """Execute combined indoor + lifestyle What-If scenario calculations."""

    @classmethod
    async def run_what_if(
        cls,
        db: AsyncSession,
        owner_id: UUID,
        payload: WhatIfRequest,
    ) -> WhatIfResponse:
        """Evaluate combined indoor and commute/cooking swap impacts."""
        profile = await ProfileService.get_or_create_default(db, owner_id)
        await AQIService.get_forecast(
            profile.city, profile.latitude, profile.longitude
        )
        indoor, swaps = await asyncio.gather(
            IndoorService.simulate(
                db,
                owner_id,
                IndoorSimulationRequest(
                    window_state=payload.window_state,
                    purifier_level=payload.purifier_level,
                    cooking_fuel=payload.target_cooking,
                    incense_usage=payload.incense_usage,
                    exhaust_fan_on=payload.exhaust_fan_on,
                ),
                profile=profile,
            ),
            SwapService.compare(
                db,
                owner_id,
                SwapComparisonRequest(
                    current_commute=CommuteMode(profile.commute_mode),
                    target_commute=payload.target_commute,
                    daily_distance_km=profile.commute_distance_km,
                    current_cooking=CookingFuel(profile.cooking_fuel),
                    target_cooking=payload.target_cooking,
                ),
                profile=profile,
            ),
        )

        return WhatIfResponse(
            city=profile.city,
            outdoor_naqi=indoor.outdoor_naqi,
            baseline_indoor_naqi=compute_naqi_from_pm25(indoor.baseline_indoor_pm25),
            simulated_indoor_naqi=indoor.projected_indoor_naqi,
            simulated_band=indoor.naqi_band,
            pm25_avoided_ugm3=round(
                indoor.pm25_avoided_ugm3 + swaps.total_pm25_avoided_ugm3, 1
            ),
            annual_co2e_saved_kg=swaps.total_co2e_saved_kg_per_year,
            monthly_cost_delta_inr=swaps.total_monthly_cost_delta_inr,
        )
