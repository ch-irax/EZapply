from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.profile import CareerProfilePayload, CareerProfileResponse
from app.services.profile_service import ProfileService

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("", response_model=CareerProfileResponse)
async def get_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CareerProfileResponse:
    return await ProfileService(db).get_profile(current_user)


@router.put("", response_model=CareerProfileResponse)
async def update_profile(
    payload: CareerProfilePayload,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CareerProfileResponse:
    return await ProfileService(db).update_profile(current_user, payload)


@router.get("/export", response_model=CareerProfileResponse)
async def export_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> CareerProfileResponse:
    return await ProfileService(db).get_profile(current_user)
