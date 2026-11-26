"""Combined What-If Simulator request and ripple-effect telemetry schemas."""

from __future__ import annotations

from pydantic import BaseModel

from app.indoor.schemas import IncenseUsage, PurifierLevel, WindowState
from app.profiles.schemas import CommuteMode, CookingFuel
from app.shared.naqi import NAQIBand


class WhatIfRequest(BaseModel):
    """Combined household intervention controls tested simultaneously."""

    window_state: WindowState = WindowState.CLOSED
    purifier_level: PurifierLevel = PurifierLevel.HIGH
    exhaust_fan_on: bool = True
    incense_usage: IncenseUsage = IncenseUsage.NONE
    target_commute: CommuteMode = CommuteMode.METRO
    target_cooking: CookingFuel = CookingFuel.INDUCTION


class WhatIfResponse(BaseModel):
    """Baseline vs simulated combined indoor + emission ripple telemetry."""

    city: str
    outdoor_naqi: int
    baseline_indoor_naqi: int
    simulated_indoor_naqi: int
    simulated_band: NAQIBand
    pm25_avoided_ugm3: float
    annual_co2e_saved_kg: float
    monthly_cost_delta_inr: float
