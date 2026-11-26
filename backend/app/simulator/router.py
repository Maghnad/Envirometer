"""FastAPI router exposing combined What-If ripple simulator."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.auth.tokens import get_current_user
from app.database import get_db
from app.simulator.schemas import WhatIfRequest, WhatIfResponse
from app.simulator.service import SimulatorService

router = APIRouter(prefix="/simulator", tags=["What-If Simulator"])


@router.post("/what-if", response_model=WhatIfResponse)
async def simulate_what_if(
    payload: WhatIfRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> WhatIfResponse:
    """Evaluate simultaneous indoor, commute, and fuel intervention impacts."""
    return await SimulatorService.run_what_if(db, current_user.id, payload)
