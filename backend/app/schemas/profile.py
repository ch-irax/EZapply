import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field, field_validator
from app.ai_engine.resume.extractor import ExtractedResumeData

EmploymentType = Literal["full-time", "part-time", "contract", "internship"]


def _validate_optional_https_url(value: str) -> str:
    cleaned = value.strip()
    if cleaned == "":
        return ""
    if not cleaned.lower().startswith("https://") or " " in cleaned:
        raise ValueError("Use a full https:// URL or leave blank.")
    return cleaned


class EducationItemSchema(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    school: str = Field(min_length=2, max_length=160)
    credential: str = Field(min_length=2, max_length=160)
    year: str = Field(min_length=4, max_length=16)


class ExperienceItemSchema(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    company: str = Field(min_length=2, max_length=160)
    title: str = Field(min_length=2, max_length=160)
    start: str = Field(min_length=4, max_length=32)
    end: str = Field(min_length=2, max_length=32)
    summary: str = Field(min_length=8, max_length=2000)


class ProjectItemSchema(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=2, max_length=160)
    summary: str = Field(min_length=8, max_length=2000)
    url: str = Field(default="", max_length=500)

    @field_validator("url")
    @classmethod
    def check_url(cls, value: str) -> str:
        return _validate_optional_https_url(value)


class CertificationItemSchema(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=2, max_length=160)
    issuer: str = Field(min_length=2, max_length=160)
    year: str = Field(min_length=4, max_length=16)


class ProfileLinksSchema(BaseModel):
    linkedin: str = Field(default="", max_length=500)
    github: str = Field(default="", max_length=500)
    portfolio: str = Field(default="", max_length=500)

    @field_validator("linkedin", "github", "portfolio")
    @classmethod
    def check_url(cls, value: str) -> str:
        return _validate_optional_https_url(value)


class JobPreferencesSchema(BaseModel):
    roles: list[str] = Field(default_factory=list)
    locations: list[str] = Field(default_factory=list)
    employmentTypes: list[EmploymentType] = Field(default_factory=list)
    salaryNote: str = Field(default="", max_length=120)


class CareerProfilePayload(BaseModel):
    firstName: str = Field(min_length=1, max_length=80)
    lastName: str = Field(min_length=1, max_length=80)
    headline: str = Field(min_length=2, max_length=160)
    email: EmailStr
    phone: str = Field(default="", max_length=40)
    location: str = Field(min_length=2, max_length=160)
    summary: str = Field(min_length=20, max_length=2000)
    yearsOfExperience: int = Field(ge=0, le=50)
    skills: list[str] = Field(min_length=1)
    education: list[EducationItemSchema] = Field(min_length=1)
    experience: list[ExperienceItemSchema] = Field(min_length=1)
    projects: list[ProjectItemSchema] = Field(default_factory=list)
    certifications: list[CertificationItemSchema] = Field(default_factory=list)
    links: ProfileLinksSchema = Field(default_factory=ProfileLinksSchema)
    preferences: JobPreferencesSchema = Field(default_factory=JobPreferencesSchema)


class CareerProfileResponse(BaseModel):
    id: uuid.UUID
    firstName: str
    lastName: str
    headline: str
    email: str
    phone: str
    location: str
    summary: str
    yearsOfExperience: int
    skills: list[str]
    education: list[dict]
    experience: list[dict]
    projects: list[ProjectItemSchema]
    certifications: list[CertificationItemSchema]
    links: ProfileLinksSchema
    preferences: JobPreferencesSchema
    updatedAt: datetime


class ResumeVersionResponse(BaseModel):
    id: uuid.UUID
    fileName: str
    format: Literal["pdf", "docx"]
    sizeBytes: int
    versionNumber: int
    isConfirmed: bool
    addedAt: datetime
    extraction: ExtractedResumeData | None = None


class ResumeConfirmRequest(BaseModel):
    extraction: ExtractedResumeData
    apply_to_profile: bool = False
