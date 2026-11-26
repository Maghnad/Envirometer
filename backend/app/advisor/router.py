"""FastAPI router exposing grounded conversational AI Air Advisor."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.advisor.schemas import AdvisorChatRequest, AdvisorChatResponse
from app.advisor.service import AdvisorService
from app.auth.models import User
from app.auth.tokens import get_current_user
from app.database import get_db
from app.shared.security import rate_limit

router = APIRouter(prefix="/advisor", tags=["AI Air Advisor"])


@router.post(
    "/chat",
    response_model=AdvisorChatResponse,
    dependencies=[Depends(rate_limit(max_requests=30, scope="advisor_chat"))],
)
async def chat_with_advisor(
    payload: AdvisorChatRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AdvisorChatResponse:
    """Answer user air-quality questions strictly from grounded telemetry."""
    return await AdvisorService.answer(db, current_user.id, payload)
