"""FastAPI router for Indoor Air Lab simulation and tiered hack catalog."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.auth.tokens import get_current_user
from app.database import get_db
from app.indoor.schemas import IndoorSimulationRequest, IndoorSimulationResponse
from app.indoor.service import IndoorService

router = APIRouter(prefix="/indoor", tags=["Indoor Air Lab"])


@router.post("/simulate", response_model=IndoorSimulationResponse)
async def simulate_indoor_air(
    payload: IndoorSimulationRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> IndoorSimulationResponse:
    """Simulate indoor room PM2.5 & NAQI under chosen controls and fuel."""
    return await IndoorService.simulate(db, current_user.id, payload)
