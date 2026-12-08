import uuid
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.job import JobListing
from app.models.workflow import ActivityLog


class JobRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_by_hash(self, user_id: uuid.UUID, external_hash: str) -> JobListing | None:
        stmt = select(JobListing).where(JobListing.user_id == user_id, JobListing.external_hash == external_hash)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def get_for_user(self, job_id: uuid.UUID, user_id: uuid.UUID) -> JobListing | None:
        stmt = (
            select(JobListing)
            .where(JobListing.id == job_id, JobListing.user_id == user_id)
            .options(selectinload(JobListing.analysis))
        )
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def list_jobs(
        self,
        user_id: uuid.UUID,
        *,
        q: str | None = None,
        workplace: str | None = None,
        employment_type: str | None = None,
        location: str | None = None,
        saved_only: bool = False,
        sort: str = "newest",
        limit: int = 20,
        offset: int = 0,
    ) -> tuple[list[JobListing], int]:
        filters = [JobListing.user_id == user_id]
        if workplace and workplace != "any":
            filters.append(JobListing.workplace == workplace)
        if employment_type and employment_type != "any":
            filters.append(JobListing.employment_type == employment_type)
        if location and location != "any":
            filters.append(JobListing.location.ilike(f"%{location.strip()}%"))
        if saved_only:
            filters.append(JobListing.is_saved.is_(True))
        if q and q.strip():
            term = f"%{q.strip()}%"
            filters.append(
                or_(
                    JobListing.title.ilike(term),
                    JobListing.company.ilike(term),
                    JobListing.summary.ilike(term),
                )
            )

        count_stmt = select(func.count()).select_from(JobListing).where(*filters)
        total = int((await self.db.execute(count_stmt)).scalar_one())

        order_col = JobListing.title.asc() if sort == "title" else JobListing.posted_at.desc()
        stmt = (
            select(JobListing)
            .where(*filters)
            .options(selectinload(JobListing.analysis))
            .order_by(order_col)
            .limit(limit)
            .offset(offset)
        )
        items = list((await self.db.execute(stmt)).scalars().all())
        return items, total

    async def log_activity(self, user_id: uuid.UUID, event_type: str, summary: str) -> None:
        self.db.add(ActivityLog(user_id=user_id, event_type=event_type, summary=summary, metadata_json={}))
