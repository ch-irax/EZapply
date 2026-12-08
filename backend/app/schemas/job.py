import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

WorkplaceType = Literal["remote", "hybrid", "onsite"]
EmploymentType = Literal["full-time", "part-time", "contract", "internship"]


class CreateManualJobRequest(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    company: str = Field(min_length=2, max_length=160)
    companyAbout: str = Field(default="", max_length=2000)
    location: str = Field(default="Remote", max_length=160)
    workplace: WorkplaceType = "remote"
    employmentType: EmploymentType = "full-time"
    salary: str | None = Field(default=None, max_length=120)
    rawDescription: str = Field(min_length=20, max_length=25000)
    sourceUrl: str | None = Field(default=None, max_length=500)


class IngestJobUrlRequest(BaseModel):
    url: str = Field(min_length=8, max_length=500)
    title: str | None = Field(default=None, max_length=200)
    company: str | None = Field(default=None, max_length=160)
    location: str | None = Field(default=None, max_length=160)


class SaveJobRequest(BaseModel):
    saved: bool


class JobAnalysisResponse(BaseModel):
    requiredSkills: list[str]
    preferredSkills: list[str]
    tools: list[str]
    educationRequirements: list[str]
    traceableSpans: dict[str, list[str]]


class JobResponse(BaseModel):
    id: uuid.UUID
    title: str
    company: str
    companyAbout: str
    location: str
    workplace: str
    employmentType: str
    experienceLabel: str
    yearsRequired: int
    salary: str | None
    postedAt: datetime
    summary: str
    responsibilities: list[str]
    skills: list[str]
    sourceName: str
    sourceUrl: str | None
    saved: bool
    analysis: JobAnalysisResponse | None = None


class JobListResponse(BaseModel):
    items: list[JobResponse]
    total: int
    limit: int
    offset: int


class JobProviderResponse(BaseModel):
    id: str
    name: str
    kind: str
    available: bool
    note: str
