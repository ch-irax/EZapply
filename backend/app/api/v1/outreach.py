import uuid
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.outreach import (
    GenerateOutreachRequest,
    OutreachDraftResponse,
    RegenerateOutreachRequest,
    UpdateOutreachRequest,
)
from app.services.outreach_service import OutreachService

router = APIRouter(prefix="/outreach", tags=["outreach"])


@router.get("", response_model=list[OutreachDraftResponse])
async def list_outreach(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[OutreachDraftResponse]:
    return await OutreachService(db).list_drafts(current_user)


@router.post("/generate", response_model=OutreachDraftResponse, status_code=status.HTTP_201_CREATED)
async def generate_outreach(
    payload: GenerateOutreachRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OutreachDraftResponse:
    return await OutreachService(db).generate_draft(current_user, payload)


@router.get("/{draft_id}", response_model=OutreachDraftResponse)
async def get_outreach(
    draft_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OutreachDraftResponse:
    return await OutreachService(db).get_draft(current_user, draft_id)


@router.put("/{draft_id}", response_model=OutreachDraftResponse)
async def update_outreach(
    draft_id: uuid.UUID,
    payload: UpdateOutreachRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OutreachDraftResponse:
    return await OutreachService(db).update_draft(current_user, draft_id, payload)


@router.post("/{draft_id}/regenerate", response_model=OutreachDraftResponse)
async def regenerate_outreach(
    draft_id: uuid.UUID,
    payload: RegenerateOutreachRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OutreachDraftResponse:
    return await OutreachService(db).regenerate_draft(current_user, draft_id, payload)


@router.delete("/{draft_id}", response_model=MessageResponse)
async def delete_outreach(
    draft_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await OutreachService(db).delete_draft(current_user, draft_id)
    return MessageResponse(message="Outreach draft deleted.")
