import uuid
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.job import (
    CreateManualJobRequest,
    IngestJobUrlRequest,
    JobListResponse,
    JobProviderResponse,
    JobResponse,
    SaveJobRequest,
)
from app.services.job_service import JobService

router = APIRouter(prefix="/jobs", tags=["jobs"])


@router.get("/providers", response_model=list[JobProviderResponse])
async def list_providers(
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[JobProviderResponse]:
    return JobService(db).get_providers()


@router.get("", response_model=JobListResponse)
async def list_jobs(
    q: str | None = Query(default=None, max_length=120),
    workplace: str | None = Query(default=None),
    employment_type: str | None = Query(default=None),
    location: str | None = Query(default=None, max_length=120),
    saved_only: bool = Query(default=False),
    sort: str = Query(default="newest", pattern="^(newest|title)$"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> JobListResponse:
    return await JobService(db).list_jobs(
        current_user,
        q=q,
        workplace=workplace,
        employment_type=employment_type,
        location=location,
        saved_only=saved_only,
        sort=sort,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def create_manual_job(
    payload: CreateManualJobRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> JobResponse:
    return await JobService(db).create_manual_job(current_user, payload)


@router.post("/ingest-url", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def ingest_job_url(
    payload: IngestJobUrlRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> JobResponse:
    return await JobService(db).ingest_from_url(current_user, payload)


@router.get("/{job_id}", response_model=JobResponse)
async def get_job(
    job_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> JobResponse:
    return await JobService(db).get_job(current_user, job_id)


@router.patch("/{job_id}/save", response_model=JobResponse)
async def save_job(
    job_id: uuid.UUID,
    payload: SaveJobRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> JobResponse:
    return await JobService(db).set_saved(current_user, job_id, payload.saved)


@router.delete("/{job_id}", response_model=MessageResponse)
async def delete_job(
    job_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await JobService(db).delete_job(current_user, job_id)
    return MessageResponse(message="Job deleted.")
