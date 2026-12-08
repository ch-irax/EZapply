import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.match import MatchBreakdownResponse, MatchWeightsRequest
from app.services.match_service import MatchService

router = APIRouter(tags=["matching"])


@router.get("/jobs/{job_id}/match", response_model=MatchBreakdownResponse)
async def get_job_match(
    job_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MatchBreakdownResponse:
    return await MatchService(db).get_match(current_user, job_id)


@router.post("/jobs/{job_id}/match", response_model=MatchBreakdownResponse)
async def compute_job_match(
    job_id: uuid.UUID,
    payload: MatchWeightsRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MatchBreakdownResponse:
    return await MatchService(db).compute_and_save(current_user, job_id, payload)


@router.get("/matches", response_model=list[MatchBreakdownResponse])
async def list_matches(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[MatchBreakdownResponse]:
    return await MatchService(db).list_matches(current_user)
