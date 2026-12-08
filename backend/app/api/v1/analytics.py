from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.analytics import ActivityLogResponse, AnalyticsResponse, UserSettingsResponse
from app.services.analytics_service import AnalyticsService

router = APIRouter(tags=["analytics"])


@router.get("/analytics", response_model=AnalyticsResponse)
async def get_analytics(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AnalyticsResponse:
    return await AnalyticsService(db).get_analytics(current_user)


@router.get("/activity", response_model=list[ActivityLogResponse])
async def list_activity(
    limit: int = Query(default=30, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ActivityLogResponse]:
    return await AnalyticsService(db).list_activity(current_user, limit=limit)


@router.get("/settings", response_model=UserSettingsResponse)
async def get_settings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserSettingsResponse:
    return await AnalyticsService(db).get_settings(current_user)


@router.put("/settings", response_model=UserSettingsResponse)
async def update_settings(
    payload: UserSettingsResponse,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserSettingsResponse:
    return await AnalyticsService(db).update_settings(current_user, payload)
