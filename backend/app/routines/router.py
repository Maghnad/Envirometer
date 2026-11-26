"""FastAPI router exposing personalized daily routines and Cleanest Window."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.auth.tokens import get_current_user
from app.database import get_db
from app.routines.schemas import DailyAirPlanResponse
from app.routines.service import RoutineService

router = APIRouter(prefix="/routines", tags=["Daily Air Plan"])


@router.get("/daily-plan", response_model=DailyAirPlanResponse)
async def get_daily_air_plan(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> DailyAirPlanResponse:
    """Return personalized hourly routine with Cleanest Window Finder telemetry."""
    return await RoutineService.generate_daily_plan(db, current_user.id)
