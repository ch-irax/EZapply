import uuid
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.tracker import CreateFollowUpRequest, FollowUpResponse, UpdateFollowUpRequest
from app.services.tracker_service import FollowUpService

router = APIRouter(prefix="/follow-ups", tags=["follow-ups"])


@router.get("", response_model=list[FollowUpResponse])
async def list_follow_ups(
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[FollowUpResponse]:
    return await FollowUpService(db).list_follow_ups(current_user, status_filter=status_filter)


@router.post("", response_model=FollowUpResponse, status_code=status.HTTP_201_CREATED)
async def create_follow_up(
    payload: CreateFollowUpRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FollowUpResponse:
    return await FollowUpService(db).create_follow_up(current_user, payload)


@router.patch("/{follow_up_id}", response_model=FollowUpResponse)
async def update_follow_up(
    follow_up_id: uuid.UUID,
    payload: UpdateFollowUpRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FollowUpResponse:
    return await FollowUpService(db).update_follow_up(current_user, follow_up_id, payload)


@router.post("/{follow_up_id}/snooze", response_model=FollowUpResponse)
async def snooze_follow_up(
    follow_up_id: uuid.UUID,
    days: int = Query(default=3, ge=1, le=30),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FollowUpResponse:
    return await FollowUpService(db).snooze_follow_up(current_user, follow_up_id, days=days)


@router.delete("/{follow_up_id}", response_model=MessageResponse)
async def delete_follow_up(
    follow_up_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await FollowUpService(db).delete_follow_up(current_user, follow_up_id)
    return MessageResponse(message="Follow-up deleted.")
