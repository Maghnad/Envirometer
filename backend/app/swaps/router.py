"""FastAPI router for Emission Swap Advisor comparisons."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.auth.tokens import get_current_user
from app.database import get_db
from app.swaps.schemas import SwapComparisonRequest, SwapComparisonResponse
from app.swaps.service import SwapService

router = APIRouter(prefix="/swaps", tags=["Emission Swap Advisor"])


@router.post("/compare", response_model=SwapComparisonResponse)
async def compare_emission_swaps(
    payload: SwapComparisonRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> SwapComparisonResponse:
    """Compare baseline vs target commute and cooking options with real math."""
    return await SwapService.compare(db, current_user.id, payload)
