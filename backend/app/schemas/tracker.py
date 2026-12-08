import uuid
from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, Field

ApplicationStage = Literal[
    "discovered",
    "interested",
    "ready",
    "applied",
    "recruiter_contacted",
    "interview_scheduled",
    "interview_completed",
    "offer_received",
    "rejected",
    "archived",
]


class UpdateApplicationRequest(BaseModel):
    stage: ApplicationStage | None = None
    resumeId: uuid.UUID | None = None
    interviewNotes: str | None = Field(default=None, max_length=5000)


class ApplicationResponse(BaseModel):
    id: uuid.UUID
    jobId: uuid.UUID
    jobTitle: str
    company: str
    resumeId: uuid.UUID | None
    stage: str
    appliedAt: datetime | None
    interviewNotes: str
    statusHistory: list[dict]
    updatedAt: datetime


class CreateFollowUpRequest(BaseModel):
    company: str = Field(min_length=2, max_length=160)
    contactName: str = Field(min_length=2, max_length=160)
    dueOn: date
    note: str = Field(default="", max_length=500)
    contactId: uuid.UUID | None = None
    jobId: uuid.UUID | None = None


class UpdateFollowUpRequest(BaseModel):
    dueOn: date | None = None
    note: str | None = Field(default=None, max_length=500)
    completed: bool | None = None


class FollowUpResponse(BaseModel):
    id: uuid.UUID
    company: str
    contactName: str
    contactId: uuid.UUID | None
    jobId: uuid.UUID | None
    dueOn: date
    note: str
    suggestedMessage: str
    completed: bool
    status: Literal["upcoming", "overdue", "completed"]
    createdAt: datetime
