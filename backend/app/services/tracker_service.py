import uuid
from datetime import date, datetime, timedelta, timezone
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.models.job import JobListing
from app.models.people import Contact
from app.models.profile import Resume
from app.models.user import User
from app.models.workflow import ActivityLog, Application, FollowUp
from app.schemas.tracker import (
    ApplicationResponse,
    CreateFollowUpRequest,
    FollowUpResponse,
    UpdateApplicationRequest,
    UpdateFollowUpRequest,
)


def _compute_follow_up_status(item: FollowUp, today: date | None = None) -> str:
    if item.completed:
        return "completed"
    ref = today or datetime.now(timezone.utc).date()
    return "overdue" if item.due_on < ref else "upcoming"


class ApplicationService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def _to_response(self, app: Application) -> ApplicationResponse:
        job = (await self.db.execute(select(JobListing).where(JobListing.id == app.job_listing_id))).scalar_one()
        return ApplicationResponse(
            id=app.id,
            jobId=app.job_listing_id,
            jobTitle=job.title,
            company=job.company,
            resumeId=app.resume_id,
            stage=app.stage,
            appliedAt=app.applied_at,
            interviewNotes=app.interview_notes,
            statusHistory=list(app.status_history or []),
            updatedAt=app.updated_at,
        )

    async def list_applications(self, user: User, stage: str | None = None) -> list[ApplicationResponse]:
        stmt = select(Application).where(Application.user_id == user.id).order_by(Application.updated_at.desc())
        if stage:
            stmt = stmt.where(Application.stage == stage)
        apps = list((await self.db.execute(stmt)).scalars().all())
        return [await self._to_response(app) for app in apps]

    async def get_application(self, user: User, application_id: uuid.UUID) -> ApplicationResponse:
        app = (
            await self.db.execute(
                select(Application).where(Application.id == application_id, Application.user_id == user.id)
            )
        ).scalar_one_or_none()
        if app is None:
            raise AppError("Application not found.", status.HTTP_404_NOT_FOUND, "application_not_found")
        return await self._to_response(app)

    async def update_application(
        self, user: User, application_id: uuid.UUID, payload: UpdateApplicationRequest
    ) -> ApplicationResponse:
        app = (
            await self.db.execute(
                select(Application).where(Application.id == application_id, Application.user_id == user.id)
            )
        ).scalar_one_or_none()
        if app is None:
            raise AppError("Application not found.", status.HTTP_404_NOT_FOUND, "application_not_found")

        now = datetime.now(timezone.utc)
        if payload.resumeId is not None:
            resume = (
                await self.db.execute(
                    select(Resume).where(Resume.id == payload.resumeId, Resume.user_id == user.id)
                )
            ).scalar_one_or_none()
            if resume is None:
                raise AppError("Resume not found.", status.HTTP_404_NOT_FOUND, "resume_not_found")
            app.resume_id = resume.id

        if payload.interviewNotes is not None:
            app.interview_notes = payload.interviewNotes.strip()

        if payload.stage is not None and payload.stage != app.stage:
            app.stage = payload.stage
            if payload.stage == "applied" and app.applied_at is None:
                app.applied_at = now
            history = list(app.status_history or [])
            history.append({"stage": payload.stage, "at": now.isoformat()})
            app.status_history = history
            self.db.add(
                ActivityLog(
                    user_id=user.id,
                    event_type="application.stage",
                    summary=f"Moved application to {payload.stage}",
                    metadata_json={"application_id": str(app.id), "stage": payload.stage},
                )
            )

        await self.db.commit()
        await self.db.refresh(app)
        return await self._to_response(app)


class FollowUpService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    def _to_response(self, item: FollowUp) -> FollowUpResponse:
        computed = _compute_follow_up_status(item)
        return FollowUpResponse(
            id=item.id,
            company=item.company,
            contactName=item.contact_name,
            contactId=item.contact_id,
            jobId=item.job_listing_id,
            dueOn=item.due_on,
            note=item.note,
            suggestedMessage=item.suggested_message,
            completed=item.completed,
            status=computed,  # type: ignore[arg-type]
            createdAt=item.created_at,
        )

    async def list_follow_ups(self, user: User, status_filter: str | None = None) -> list[FollowUpResponse]:
        stmt = select(FollowUp).where(FollowUp.user_id == user.id).order_by(FollowUp.due_on.asc())
        items = list((await self.db.execute(stmt)).scalars().all())
        responses = [self._to_response(item) for item in items]
        if status_filter in {"upcoming", "overdue", "completed"}:
            responses = [r for r in responses if r.status == status_filter]
        return responses

    async def create_follow_up(self, user: User, payload: CreateFollowUpRequest) -> FollowUpResponse:
        if payload.contactId is not None:
            contact = (
                await self.db.execute(
                    select(Contact).where(Contact.id == payload.contactId, Contact.user_id == user.id)
                )
            ).scalar_one_or_none()
            if contact is None:
                raise AppError("Contact not found.", status.HTTP_404_NOT_FOUND, "contact_not_found")

        if payload.jobId is not None:
            job = (
                await self.db.execute(
                    select(JobListing).where(JobListing.id == payload.jobId, JobListing.user_id == user.id)
                )
            ).scalar_one_or_none()
            if job is None:
                raise AppError("Job listing not found.", status.HTTP_404_NOT_FOUND, "job_not_found")

        first = payload.contactName.strip().split(" ")[0]
        suggested = (
            f"Hello {first}, following up briefly on my interest in {payload.company.strip()}. "
            "Please let me know if any additional context would be helpful."
        )
        item = FollowUp(
            user_id=user.id,
            contact_id=payload.contactId,
            job_listing_id=payload.jobId,
            company=payload.company.strip(),
            contact_name=payload.contactName.strip(),
            due_on=payload.dueOn,
            note=payload.note.strip(),
            suggested_message=suggested,
            completed=False,
        )
        self.db.add(item)
        self.db.add(
            ActivityLog(
                user_id=user.id,
                event_type="follow_up.create",
                summary=f"Scheduled follow-up for {item.company}",
                metadata_json={},
            )
        )
        await self.db.commit()
        await self.db.refresh(item)
        return self._to_response(item)

    async def update_follow_up(
        self, user: User, follow_up_id: uuid.UUID, payload: UpdateFollowUpRequest
    ) -> FollowUpResponse:
        item = (
            await self.db.execute(
                select(FollowUp).where(FollowUp.id == follow_up_id, FollowUp.user_id == user.id)
            )
        ).scalar_one_or_none()
        if item is None:
            raise AppError("Follow-up not found.", status.HTTP_404_NOT_FOUND, "follow_up_not_found")

        if payload.dueOn is not None:
            item.due_on = payload.dueOn
        if payload.note is not None:
            item.note = payload.note.strip()
        if payload.completed is not None:
            item.completed = payload.completed
            if payload.completed:
                self.db.add(
                    ActivityLog(
                        user_id=user.id,
                        event_type="follow_up.complete",
                        summary=f"Completed follow-up for {item.company}",
                        metadata_json={},
                    )
                )

        await self.db.commit()
        await self.db.refresh(item)
        return self._to_response(item)

    async def snooze_follow_up(self, user: User, follow_up_id: uuid.UUID, days: int = 3) -> FollowUpResponse:
        item = (
            await self.db.execute(
                select(FollowUp).where(FollowUp.id == follow_up_id, FollowUp.user_id == user.id)
            )
        ).scalar_one_or_none()
        if item is None:
            raise AppError("Follow-up not found.", status.HTTP_404_NOT_FOUND, "follow_up_not_found")

        item.due_on = datetime.now(timezone.utc).date() + timedelta(days=days)
        item.completed = False
        await self.db.commit()
        await self.db.refresh(item)
        return self._to_response(item)

    async def delete_follow_up(self, user: User, follow_up_id: uuid.UUID) -> None:
        item = (
            await self.db.execute(
                select(FollowUp).where(FollowUp.id == follow_up_id, FollowUp.user_id == user.id)
            )
        ).scalar_one_or_none()
        if item is None:
            raise AppError("Follow-up not found.", status.HTTP_404_NOT_FOUND, "follow_up_not_found")
        await self.db.delete(item)
        await self.db.commit()
