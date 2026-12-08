import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

OutreachKind = Literal[
    "connection",
    "recruiter",
    "hr",
    "referral",
    "application_email",
    "follow_up",
    "thank_you",
]

OutreachTone = Literal["professional", "friendly", "concise", "formal", "confident", "direct", "warm"]


class GenerateOutreachRequest(BaseModel):
    kind: OutreachKind
    tone: OutreachTone = "professional"
    contactId: uuid.UUID | None = None
    jobId: uuid.UUID | None = None
    variant: int = Field(default=0, ge=0, le=100)
    customSubject: str | None = Field(default=None, max_length=240)
    customBody: str | None = Field(default=None, min_length=20, max_length=4000)


class UpdateOutreachRequest(BaseModel):
    subject: str = Field(default="", max_length=240)
    body: str = Field(min_length=20, max_length=4000)
    tone: OutreachTone | None = None


class RegenerateOutreachRequest(BaseModel):
    tone: OutreachTone | None = None
    variant: int | None = Field(default=None, ge=0, le=100)


class OutreachVersionResponse(BaseModel):
    versionNumber: int
    subject: str
    body: str
    tone: str
    createdAt: datetime


class OutreachDraftResponse(BaseModel):
    id: uuid.UUID
    kind: str
    tone: str
    channel: str
    contactId: uuid.UUID | None
    jobId: uuid.UUID | None
    subject: str
    body: str
    currentVersion: int
    versions: list[OutreachVersionResponse] = Field(default_factory=list)
    createdAt: datetime
    updatedAt: datetime
