"""Service gathering grounded engine outputs before invoking LangGraph."""

from __future__ import annotations

import asyncio
from typing import Any
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.advisor.graph import (
    AdvisorState,
    build_advisor_graph,
    format_advisor_response,
)
from app.advisor.schemas import (
    AdvisorChatRequest,
    AdvisorChatResponse,
    GroundedTelemetryRef,
)
from app.aqi.service import AQIService
from app.indoor.schemas import IndoorSimulationRequest
from app.indoor.service import IndoorService
from app.profiles.schemas import CommuteMode, CookingFuel
from app.profiles.service import ProfileService
from app.routines.service import RoutineService
from app.shared.llm_client import LLMClient
from app.swaps.schemas import SwapComparisonRequest
from app.swaps.service import SwapService


class AdvisorService:
    """Orchestrate deterministic engine reads and LangGraph advisor response."""

    @classmethod
    async def answer(
        cls,
        db: AsyncSession,
        owner_id: UUID,
        payload: AdvisorChatRequest,
        llm_client: LLMClient | None = None,
    ) -> AdvisorChatResponse:
        """Gather grounded telemetry across engines and execute advisor graph."""
        profile = await ProfileService.get_or_create_default(db, owner_id)
        await AQIService.get_forecast(
            profile.city, profile.latitude, profile.longitude
        )
        routine, indoor, swaps = await asyncio.gather(
            RoutineService.generate_daily_plan(
                db, owner_id, llm_client, profile=profile
            ),
            IndoorService.simulate(
                db,
                owner_id,
                IndoorSimulationRequest(cooking_fuel=CookingFuel(profile.cooking_fuel)),
                profile=profile,
            ),
            SwapService.compare(
                db,
                owner_id,
                SwapComparisonRequest(
                    current_commute=CommuteMode(profile.commute_mode),
                    daily_distance_km=profile.commute_distance_km,
                    current_cooking=CookingFuel(profile.cooking_fuel),
                ),
                profile=profile,
            ),
        )

        telemetry = GroundedTelemetryRef(
            city=profile.city,
            outdoor_naqi=routine.current_naqi,
            outdoor_band=routine.current_band,
            cleanest_window=(
                f"{routine.cleanest_window.start_hour} - "
                f"{routine.cleanest_window.end_hour}"
            ),
            projected_indoor_naqi=indoor.projected_indoor_naqi,
            pm25_avoided_ugm3=round(
                indoor.pm25_avoided_ugm3 + swaps.total_pm25_avoided_ugm3, 1
            ),
            co2e_saved_kg_per_year=swaps.total_co2e_saved_kg_per_year,
        )

        graph: Any = build_advisor_graph(llm_client or LLMClient())
        initial_state: AdvisorState = {
            "question": payload.message,
            "telemetry": telemetry,
            "guidance_note": "",
            "reply": "",
            "mode": "deterministic_grounded",
        }
        final_state: AdvisorState = await graph.ainvoke(initial_state)
        return format_advisor_response(final_state)
