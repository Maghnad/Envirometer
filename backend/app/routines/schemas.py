"""Pydantic schemas for personalized hour-by-hour daily air routines."""

from __future__ import annotations

from pydantic import BaseModel

from app.shared.naqi import NAQIBand


class CleanestWindow(BaseModel):
    """Best continuous ventilation window across the next 24 hours."""

    start_hour: str
    end_hour: str
    avg_pm25: float
    avg_naqi: int
    band: NAQIBand
    pm25_avoided_vs_peak_ugm3: float


class RoutineSlot(BaseModel):
    """Actionable scheduled slot within a household's daily air plan."""

    slot_label: str
    time_window: str
    activity: str
    recommendation: str
    expected_naqi: int
    band: NAQIBand
    pm25_avoided_ugm3: float
    co2e_saved_kg: float
    cost_delta_inr: float


class DailyAirPlanResponse(BaseModel):
    """Complete daily routine with Cleanest Window Finder and telemetry totals."""

    city: str
    current_naqi: int
    current_band: NAQIBand
    cleanest_window: CleanestWindow
    slots: list[RoutineSlot]
    total_pm25_avoided_ugm3: float
    total_co2e_saved_kg: float
    narrative_summary: str
