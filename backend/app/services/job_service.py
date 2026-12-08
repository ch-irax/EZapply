import hashlib
import uuid
from datetime import datetime, timezone
from fastapi import status
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_engine.jobs.analyzer import analyze_job_description
from app.core.exceptions import AppError
from app.integrations.job_providers import list_job_providers
from app.models.job import JobAnalysis, JobListing
from app.models.user import User
from app.models.workflow import Application
from app.repositories.job_repository import JobRepository
from app.schemas.job import (
    CreateManualJobRequest,
    IngestJobUrlRequest,
    JobAnalysisResponse,
    JobListResponse,
    JobProviderResponse,
    JobResponse,
)
from app.utils.ssrf import fetch_public_text, validate_public_url


def _job_hash(*parts: str) -> str:
    joined = "|".join(p.strip().lower() for p in parts if p)
    return hashlib.sha256(joined.encode("utf-8")).hexdigest()


def _to_job_response(job: JobListing) -> JobResponse:
    analysis_resp = None
    if job.analysis is not None:
        analysis_resp = JobAnalysisResponse(
            requiredSkills=list(job.analysis.required_skills),
            preferredSkills=list(job.analysis.preferred_skills),
            tools=list(job.analysis.tools),
            educationRequirements=list(job.analysis.education_requirements),
            traceableSpans=dict(job.analysis.traceable_spans),
        )
    return JobResponse(
        id=job.id,
        title=job.title,
        company=job.company,
        companyAbout=job.company_about,
        location=job.location,
        workplace=job.workplace,
        employmentType=job.employment_type,
        experienceLabel=job.experience_label,
        yearsRequired=job.years_required,
        salary=job.salary,
        postedAt=job.posted_at,
        summary=job.summary,
        responsibilities=list(job.responsibilities),
        skills=list(job.skills),
        sourceName=job.source_name,
        sourceUrl=job.source_url,
        saved=job.is_saved,
        analysis=analysis_resp,
    )


class JobService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = JobRepository(db)

    def get_providers(self) -> list[JobProviderResponse]:
        return [
            JobProviderResponse(
                id=p.id, name=p.name, kind=p.kind, available=p.available, note=p.note
            )
            for p in list_job_providers()
        ]

    async def create_manual_job(self, user: User, payload: CreateManualJobRequest) -> JobResponse:
        safe_url = validate_public_url(payload.sourceUrl) if payload.sourceUrl else None
        ext_hash = _job_hash(payload.title, payload.company, safe_url or payload.rawDescription[:500])
        if await self.repo.get_by_hash(user.id, ext_hash) is not None:
            raise AppError("This job listing is already in your workspace.", status.HTTP_409_CONFLICT, "duplicate_job")

        analyzed = await analyze_job_description(
            payload.rawDescription,
            title_hint=payload.title.strip(),
            company_hint=payload.company.strip(),
            location_hint=payload.location.strip(),
        )
        now = datetime.now(timezone.utc)
        job = JobListing(
            user_id=user.id,
            title=analyzed.title,
            company=analyzed.company,
            company_about=payload.companyAbout.strip(),
            location=analyzed.location,
            workplace=payload.workplace,
            employment_type=payload.employmentType,
            experience_label=analyzed.experience_label,
            years_required=analyzed.years_required,
            salary=payload.salary or analyzed.salary,
            posted_at=now,
            summary=analyzed.summary,
            responsibilities=analyzed.responsibilities,
            skills=analyzed.required_skills,
            source_name="manual",
            source_url=safe_url,
            external_hash=ext_hash,
            raw_description=payload.rawDescription.strip(),
            is_saved=False,
        )
        self.db.add(job)
        await self.db.flush()

        self.db.add(
            JobAnalysis(
                job_listing_id=job.id,
                required_skills=analyzed.required_skills,
                preferred_skills=analyzed.preferred_skills,
                tools=analyzed.tools,
                education_requirements=analyzed.education_requirements,
                traceable_spans=analyzed.traceable_spans,
            )
        )
        self.db.add(
            Application(
                user_id=user.id,
                job_listing_id=job.id,
                stage="discovered",
                status_history=[{"stage": "discovered", "at": now.isoformat()}],
            )
        )
        await self.repo.log_activity(user.id, "job.create", f"Added job {job.title} at {job.company}")
        await self.db.commit()

        loaded = await self.repo.get_for_user(job.id, user.id)
        assert loaded is not None
        return _to_job_response(loaded)

    async def ingest_from_url(self, user: User, payload: IngestJobUrlRequest) -> JobResponse:
        final_url, raw_html_or_text = await fetch_public_text(payload.url)
        ext_hash = _job_hash("url", final_url)
        if await self.repo.get_by_hash(user.id, ext_hash) is not None:
            raise AppError("This job URL has already been ingested.", status.HTTP_409_CONFLICT, "duplicate_job")

        analyzed = await analyze_job_description(
            raw_html_or_text,
            title_hint=payload.title,
            company_hint=payload.company,
            location_hint=payload.location,
        )
        now = datetime.now(timezone.utc)
        job = JobListing(
            user_id=user.id,
            title=analyzed.title,
            company=analyzed.company,
            company_about="",
            location=analyzed.location,
            workplace=analyzed.workplace if analyzed.workplace in {"remote", "hybrid", "onsite"} else "remote",
            employment_type=(
                analyzed.employment_type
                if analyzed.employment_type in {"full-time", "part-time", "contract", "internship"}
                else "full-time"
            ),
            experience_label=analyzed.experience_label,
            years_required=analyzed.years_required,
            salary=analyzed.salary,
            posted_at=now,
            summary=analyzed.summary,
            responsibilities=analyzed.responsibilities,
            skills=analyzed.required_skills,
            source_name="public_url",
            source_url=final_url,
            external_hash=ext_hash,
            raw_description=raw_html_or_text[:25000],
            is_saved=False,
        )
        self.db.add(job)
        await self.db.flush()

        self.db.add(
            JobAnalysis(
                job_listing_id=job.id,
                required_skills=analyzed.required_skills,
                preferred_skills=analyzed.preferred_skills,
                tools=analyzed.tools,
                education_requirements=analyzed.education_requirements,
                traceable_spans=analyzed.traceable_spans,
            )
        )
        self.db.add(
            Application(
                user_id=user.id,
                job_listing_id=job.id,
                stage="discovered",
                status_history=[{"stage": "discovered", "at": now.isoformat()}],
            )
        )
        await self.repo.log_activity(user.id, "job.ingest_url", f"Ingested job {job.title} from URL")
        await self.db.commit()

        loaded = await self.repo.get_for_user(job.id, user.id)
        assert loaded is not None
        return _to_job_response(loaded)

    async def list_jobs(
        self,
        user: User,
        *,
        q: str | None,
        workplace: str | None,
        employment_type: str | None,
        location: str | None,
        saved_only: bool,
        sort: str,
        limit: int,
        offset: int,
    ) -> JobListResponse:
        items, total = await self.repo.list_jobs(
            user.id,
            q=q,
            workplace=workplace,
            employment_type=employment_type,
            location=location,
            saved_only=saved_only,
            sort=sort,
            limit=limit,
            offset=offset,
        )
        return JobListResponse(
            items=[_to_job_response(item) for item in items],
            total=total,
            limit=limit,
            offset=offset,
        )

    async def get_job(self, user: User, job_id: uuid.UUID) -> JobResponse:
        job = await self.repo.get_for_user(job_id, user.id)
        if job is None:
            raise AppError("Job listing not found.", status.HTTP_404_NOT_FOUND, "job_not_found")
        return _to_job_response(job)

    async def set_saved(self, user: User, job_id: uuid.UUID, saved: bool) -> JobResponse:
        job = await self.repo.get_for_user(job_id, user.id)
        if job is None:
            raise AppError("Job listing not found.", status.HTTP_404_NOT_FOUND, "job_not_found")
        job.is_saved = saved
        await self.repo.log_activity(
            user.id,
            "job.save" if saved else "job.unsave",
            f"{'Saved' if saved else 'Unsaved'} {job.title} at {job.company}",
        )
        await self.db.commit()
        return _to_job_response(job)

    async def delete_job(self, user: User, job_id: uuid.UUID) -> None:
        job = await self.repo.get_for_user(job_id, user.id)
        if job is None:
            raise AppError("Job listing not found.", status.HTTP_404_NOT_FOUND, "job_not_found")
        await self.db.delete(job)
        await self.repo.log_activity(user.id, "job.delete", f"Deleted job {job.title}")
        await self.db.commit()
