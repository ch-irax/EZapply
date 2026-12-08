import uuid
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.approval import (
    ApprovalResponse,
    PrepareActionResponse,
    SubmitApprovalRequest,
)
from app.services.approval_service import ApprovalService

router = APIRouter(prefix="/approvals", tags=["approvals"])


@router.get("", response_model=list[ApprovalResponse])
async def list_approvals(
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ApprovalResponse]:
    return await ApprovalService(db).list_approvals(current_user, status_filter=status_filter)


@router.post("", response_model=ApprovalResponse, status_code=status.HTTP_201_CREATED)
async def submit_approval(
    payload: SubmitApprovalRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApprovalResponse:
    return await ApprovalService(db).submit_for_approval(current_user, payload)


@router.post("/{approval_id}/approve", response_model=ApprovalResponse)
async def approve_item(
    approval_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApprovalResponse:
    return await ApprovalService(db).approve(current_user, approval_id)


@router.post("/{approval_id}/reject", response_model=ApprovalResponse)
async def reject_item(
    approval_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApprovalResponse:
    return await ApprovalService(db).reject(current_user, approval_id)


@router.post("/{approval_id}/prepare-action", response_model=PrepareActionResponse)
async def prepare_manual_action(
    approval_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PrepareActionResponse:
    return await ApprovalService(db).prepare_action(current_user, approval_id)


@router.post("/{approval_id}/complete", response_model=ApprovalResponse)
async def complete_item(
    approval_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ApprovalResponse:
    return await ApprovalService(db).complete(current_user, approval_id)
