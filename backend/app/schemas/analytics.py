import uuid
from datetime import datetime
from pydantic import BaseModel


class StageCount(BaseModel):
    stage: str
    label: str
    count: int


class FollowUpStats(BaseModel):
    upcoming: int
    overdue: int
    completed: int


class MatchBandCount(BaseModel):
    band: str
    count: int


class ConversionRates(BaseModel):
    appliedToInterview: float
    interviewToOffer: float


class AnalyticsResponse(BaseModel):
    jobsDiscovered: int
    relevantJobs: int
    savedJobs: int
    applicationsTotal: int
    recruiterContacts: int
    outreachDrafts: int
    interviews: int
    offers: int
    approvalRate: float
    conversionRates: ConversionRates
    byStage: list[StageCount]
    followUps: FollowUpStats
    matchBands: list[MatchBandCount]


class ActivityLogResponse(BaseModel):
    id: uuid.UUID
    eventType: str
    summary: str
    createdAt: datetime


class NotificationSettingsSchema(BaseModel):
    jobs: bool
    followUps: bool
    approvals: bool
    productUpdates: bool


class PrivacySettingsSchema(BaseModel):
    retainDraftsInSession: bool
    shareUsagePreview: bool


class UserSettingsResponse(BaseModel):
    notifications: NotificationSettingsSchema
    privacy: PrivacySettingsSchema
