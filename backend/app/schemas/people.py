import uuid
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator

PersonCategory = Literal[
    "hr",
    "talent_acquisition",
    "recruiter",
    "hiring_manager",
    "department_manager",
    "employee",
    "referral",
]


def _validate_optional_url(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not (cleaned.lower().startswith("https://") or cleaned.lower().startswith("http://")) or " " in cleaned:
        raise ValueError("Use a valid http:// or https:// URL.")
    return cleaned


class CreateContactRequest(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    role: str = Field(min_length=2, max_length=160)
    category: PersonCategory
    company: str = Field(min_length=2, max_length=160)
    location: str = Field(default="", max_length=160)
    publicProfileUrl: str | None = Field(default=None, max_length=500)
    publicContactInfo: str | None = Field(default=None, max_length=320)
    providerName: str = Field(default="manual_public", min_length=2, max_length=80)
    sourceUrl: str | None = Field(default=None, max_length=500)
    targetCompany: str | None = Field(default=None, max_length=160)

    @field_validator("publicProfileUrl", "sourceUrl")
    @classmethod
    def check_urls(cls, value: str | None) -> str | None:
        return _validate_optional_url(value)


class ContactSourceResponse(BaseModel):
    providerName: str
    sourceUrl: str | None
    verifiedAt: datetime | None


class PersonResponse(BaseModel):
    id: uuid.UUID
    name: str
    role: str
    category: str
    company: str
    location: str
    publicProfileUrl: str | None
    publicContactInfo: str | None
    relevance: int
    relevanceNote: str
    saved: bool
    sources: list[ContactSourceResponse]
    createdAt: datetime


class PeopleListResponse(BaseModel):
    items: list[PersonResponse]
    total: int
    limit: int
    offset: int


class PeopleProviderResponse(BaseModel):
    id: str
    name: str
    available: bool
    note: str
