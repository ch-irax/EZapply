import uuid
from datetime import datetime
from pydantic import BaseModel, Field


class MatchWeightsRequest(BaseModel):
    technical: float = Field(default=0.35, ge=0.0, le=1.0)
    projects: float = Field(default=0.20, ge=0.0, le=1.0)
    experience: float = Field(default=0.20, ge=0.0, le=1.0)
    education: float = Field(default=0.10, ge=0.0, le=1.0)
    keyword: float = Field(default=0.15, ge=0.0, le=1.0)


class MatchBreakdownResponse(BaseModel):
    id: uuid.UUID
    jobId: uuid.UUID
    overall: int
    technical: int
    experience: int
    projects: int
    education: int
    keyword: int
    semanticSimilarity: float | None
    matchedSkills: list[str]
    missingSkills: list[str]
    unknownFields: list[str]
    suggestions: list[str]
    explanation: str
    weights: dict[str, float]
    updatedAt: datetime
