"""Service orchestrating personalized Daily Air Plans with grounded LLM polish."""

from __future__ import annotations

from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from app.aqi.service import AQIService
from app.profiles.models import HouseholdProfile
from app.profiles.service import ProfileService
from app.routines.schemas import DailyAirPlanResponse, RoutineSlot
from app.routines.window_finder import (
    build_daily_slots,
    find_cleanest_ventilation_window,
)
from app.shared.llm_client import LLMClient


def _build_deterministic_summary(
    profile: HouseholdProfile,
    current_naqi: int,
    slots: list[RoutineSlot],
) -> str:
    """Create a factual fallback narrative grounded strictly in computed values."""
    vent = slots[0]
    commute = slots[2]
    return (
        f"For {profile.household_name} in {profile.city} (NAQI {current_naqi}), "
        f"best cross-ventilation occurs between {vent.time_window} "
        f"(avoiding {vent.pm25_avoided_ugm3:.1f} µg/m³ vs peak smog). "
        f"Commute shift guidance saves {commute.co2e_saved_kg:.2f} kg CO2e today."
    )


class RoutineService:
    """Generate personalized daily routines from live forecasts and profile data."""

    @classmethod
    async def generate_daily_plan(
        cls,
        db: AsyncSession,
        owner_id: UUID,
        llm_client: LLMClient | None = None,
        profile: HouseholdProfile | None = None,
    ) -> DailyAirPlanResponse:
        """Build a 4-slot daily air routine grounded in 48h forecast metrics."""
        resolved_profile = profile or await ProfileService.get_or_create_default(
            db, owner_id
        )
        forecast = await AQIService.get_forecast(
            resolved_profile.city,
            resolved_profile.latitude,
            resolved_profile.longitude,
        )

        cleanest = find_cleanest_ventilation_window(forecast.hourly)
        slots = build_daily_slots(forecast.hourly, resolved_profile, cleanest)
        total_avoided = round(sum(slot.pm25_avoided_ugm3 for slot in slots) / 4.0, 1)
        total_co2 = round(sum(slot.co2e_saved_kg for slot in slots), 2)

        narrative = _build_deterministic_summary(
            resolved_profile, forecast.current_naqi, slots
        )
        client = llm_client or LLMClient()
        if client.is_configured:
            ai_summary = await client.generate_text(
                system_prompt=(
                    "Summarize this household air routine in 2 concise sentences "
                    "using ONLY the provided numbers."
                ),
                user_prompt=narrative,
            )
            if ai_summary:
                narrative = ai_summary

        return DailyAirPlanResponse(
            city=resolved_profile.city,
            current_naqi=forecast.current_naqi,
            current_band=forecast.current_band,
            cleanest_window=cleanest,
            slots=slots,
            total_pm25_avoided_ugm3=total_avoided,
            total_co2e_saved_kg=total_co2,
            narrative_summary=narrative,
        )
