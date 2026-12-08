import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

ApprovalStatus = Literal[
    "DRAFT",
    "PENDING_APPROVAL",
    "APPROVED",
    "USER_ACTION_REQUIRED",
    "COMPLETED",
    "REJECTED",
    "EXPIRED",
]


class SubmitApprovalRequest(BaseModel):
    draftId: uuid.UUID
    expiresInHours: int = Field(default=72, ge=1, le=720)


class ApprovalResponse(BaseModel):
    id: uuid.UUID
    draftId: uuid.UUID
    contactId: uuid.UUID | None
    actionType: str
    channel: str
    contentVersion: int
    contentHash: str
    status: str
    subject: str
    body: str
    personName: str
    company: str
    roleTitle: str
    destinationUrl: str | None
    decidedAt: datetime | None
    completedAt: datetime | None
    expiresAt: datetime | None
    createdAt: datetime


class PrepareActionResponse(BaseModel):
    approvalId: uuid.UUID
    status: str
    channel: str
    subject: str
    body: str
    destinationUrl: str
    manualExecutionNotice: str
