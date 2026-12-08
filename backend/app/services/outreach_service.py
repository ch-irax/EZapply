import hashlib
import uuid
from fastapi import status
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_engine.outreach.generator import channel_for_kind, generate_outreach_draft
from app.core.exceptions import AppError
from app.models.user import User
from app.models.workflow import OutreachDraft, OutreachVersion
from app.repositories.job_repository import JobRepository
from app.repositories.outreach_repository import OutreachRepository
from app.repositories.people_repository import PeopleRepository
from app.repositories.profile_repository import ProfileRepository
from app.schemas.outreach import (
    GenerateOutreachRequest,
    OutreachDraftResponse,
    OutreachVersionResponse,
    RegenerateOutreachRequest,
    UpdateOutreachRequest,
)


def compute_content_hash(subject: str, body: str) -> str:
    payload = f"{subject.strip()}\n---\n{body.strip()}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _to_response(draft: OutreachDraft) -> OutreachDraftResponse:
    versions = sorted(draft.versions, key=lambda v: v.version_number, reverse=True)
    return OutreachDraftResponse(
        id=draft.id,
        kind=draft.kind,
        tone=draft.tone,
        channel=draft.channel,
        contactId=draft.contact_id,
        jobId=draft.job_listing_id,
        subject=draft.subject,
        body=draft.body,
        currentVersion=draft.current_version,
        versions=[
            OutreachVersionResponse(
                versionNumber=v.version_number,
                subject=v.subject,
                body=v.body,
                tone=v.tone,
                createdAt=v.created_at,
            )
            for v in versions
        ],
        createdAt=draft.created_at,
        updatedAt=draft.updated_at,
    )


class OutreachService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = OutreachRepository(db)
        self.profile_repo = ProfileRepository(db)
        self.people_repo = PeopleRepository(db)
        self.job_repo = JobRepository(db)

    async def _resolve_context(
        self, user: User, contact_id: uuid.UUID | None, job_id: uuid.UUID | None
    ) -> tuple[str, str, list[str], str, str, str, str]:
        profile = await self.profile_repo.get_profile_by_user_id(user.id)
        sender_name = user.name
        sender_headline = profile.headline if profile else ""
        sender_skills = [s.name for s in profile.skills] if profile else []

        recipient_name = "there"
        company = "your team"
        role_title = "the open role"
        job_summary = ""

        if contact_id is not None:
            contact = await self.people_repo.get_for_user(contact_id, user.id)
            if contact is None:
                raise AppError("Contact not found.", status.HTTP_404_NOT_FOUND, "contact_not_found")
            recipient_name = contact.name
            company = contact.company

        if job_id is not None:
            job = await self.job_repo.get_for_user(job_id, user.id)
            if job is None:
                raise AppError("Job listing not found.", status.HTTP_404_NOT_FOUND, "job_not_found")
            role_title = job.title
            if contact_id is None:
                company = job.company
            job_summary = job.summary

        return sender_name, sender_headline, sender_skills, recipient_name, company, role_title, job_summary

    async def list_drafts(self, user: User) -> list[OutreachDraftResponse]:
        drafts = await self.repo.list_for_user(user.id)
        return [_to_response(d) for d in drafts]

    async def get_draft(self, user: User, draft_id: uuid.UUID) -> OutreachDraftResponse:
        draft = await self.repo.get_for_user(draft_id, user.id)
        if draft is None:
            raise AppError("Outreach draft not found.", status.HTTP_404_NOT_FOUND, "draft_not_found")
        return _to_response(draft)

    async def generate_draft(self, user: User, payload: GenerateOutreachRequest) -> OutreachDraftResponse:
        sender_name, sender_headline, sender_skills, recipient_name, company, role_title, job_summary = (
            await self._resolve_context(user, payload.contactId, payload.jobId)
        )
        channel = channel_for_kind(payload.kind)

        if payload.customBody is not None:
            subject = (payload.customSubject or "").strip() if channel == "email" else ""
            body = payload.customBody.strip()
        else:
            generated = await generate_outreach_draft(
                kind=payload.kind,
                tone=payload.tone,
                variant=payload.variant,
                sender_name=sender_name,
                sender_headline=sender_headline,
                sender_skills=sender_skills,
                recipient_name=recipient_name,
                company=company,
                role_title=role_title,
                job_summary=job_summary,
            )
            subject = generated.subject if channel == "email" else ""
            body = generated.body

        draft = OutreachDraft(
            user_id=user.id,
            contact_id=payload.contactId,
            job_listing_id=payload.jobId,
            kind=payload.kind,
            tone=payload.tone,
            channel=channel,
            subject=subject,
            body=body,
            current_version=1,
        )
        self.db.add(draft)
        await self.db.flush()

        self.db.add(
            OutreachVersion(
                draft_id=draft.id,
                version_number=1,
                subject=subject,
                body=body,
                tone=payload.tone,
            )
        )
        await self.repo.log_activity(user.id, "outreach.create", f"Created {payload.kind} outreach draft")
        await self.db.commit()

        loaded = await self.repo.get_for_user(draft.id, user.id)
        assert loaded is not None
        return _to_response(loaded)

    def _invalidate_approval_if_material_change(self, draft: OutreachDraft, new_subject: str, new_body: str) -> None:
        approval = draft.approval
        if approval is None:
            return
        if approval.status in {"REJECTED", "EXPIRED", "COMPLETED"}:
            raise AppError("Closed or expired drafts cannot be modified.", status.HTTP_400_BAD_REQUEST, "draft_closed")
        new_hash = compute_content_hash(new_subject, new_body)
        if new_hash != approval.content_hash and approval.status in {"APPROVED", "USER_ACTION_REQUIRED"}:
            approval.status = "PENDING_APPROVAL"
            approval.content_version = draft.current_version
            approval.content_hash = new_hash
            approval.decided_at = None

    async def update_draft(
        self, user: User, draft_id: uuid.UUID, payload: UpdateOutreachRequest
    ) -> OutreachDraftResponse:
        draft = await self.repo.get_for_user(draft_id, user.id)
        if draft is None:
            raise AppError("Outreach draft not found.", status.HTTP_404_NOT_FOUND, "draft_not_found")

        new_subject = payload.subject.strip() if draft.channel == "email" else ""
        new_body = payload.body.strip()
        new_tone = payload.tone or draft.tone
        next_version = draft.current_version + 1

        draft.current_version = next_version
        self._invalidate_approval_if_material_change(draft, new_subject, new_body)

        draft.subject = new_subject
        draft.body = new_body
        draft.tone = new_tone
        self.db.add(
            OutreachVersion(
                draft_id=draft.id,
                version_number=next_version,
                subject=new_subject,
                body=new_body,
                tone=new_tone,
            )
        )
        await self.repo.log_activity(user.id, "outreach.update", f"Updated outreach draft (v{next_version})")
        await self.db.commit()

        self.db.expire(draft)
        loaded = await self.repo.get_for_user(draft_id, user.id)
        assert loaded is not None
        return _to_response(loaded)

    async def delete_draft(self, user: User, draft_id: uuid.UUID) -> None:
        draft = await self.repo.get_for_user(draft_id, user.id)
        if draft is None:
            raise AppError("Outreach draft not found.", status.HTTP_404_NOT_FOUND, "draft_not_found")
        await self.db.delete(draft)
        await self.repo.log_activity(user.id, "outreach.delete", f"Deleted {draft.kind} outreach draft")
        await self.db.commit()

    async def regenerate_draft(
        self, user: User, draft_id: uuid.UUID, payload: RegenerateOutreachRequest
    ) -> OutreachDraftResponse:
        draft = await self.repo.get_for_user(draft_id, user.id)
        if draft is None:
            raise AppError("Outreach draft not found.", status.HTTP_404_NOT_FOUND, "draft_not_found")

        sender_name, sender_headline, sender_skills, recipient_name, company, role_title, job_summary = (
            await self._resolve_context(user, draft.contact_id, draft.job_listing_id)
        )
        tone = payload.tone or draft.tone
        variant = payload.variant if payload.variant is not None else draft.current_version
        generated = await generate_outreach_draft(
            kind=draft.kind,
            tone=tone,
            variant=variant,
            sender_name=sender_name,
            sender_headline=sender_headline,
            sender_skills=sender_skills,
            recipient_name=recipient_name,
            company=company,
            role_title=role_title,
            job_summary=job_summary,
        )
        new_subject = generated.subject if draft.channel == "email" else ""
        new_body = generated.body
        next_version = draft.current_version + 1

        draft.current_version = next_version
        self._invalidate_approval_if_material_change(draft, new_subject, new_body)

        draft.subject = new_subject
        draft.body = new_body
        draft.tone = tone
        self.db.add(
            OutreachVersion(
                draft_id=draft.id,
                version_number=next_version,
                subject=new_subject,
                body=new_body,
                tone=tone,
            )
        )
        await self.repo.log_activity(user.id, "outreach.regenerate", f"Regenerated outreach draft (v{next_version})")
        await self.db.commit()

        self.db.expire(draft)
        loaded = await self.repo.get_for_user(draft_id, user.id)
        assert loaded is not None
        return _to_response(loaded)

    async def delete_draft(self, user: User, draft_id: uuid.UUID) -> None:
        draft = await self.repo.get_for_user(draft_id, user.id)
        if draft is None:
            raise AppError("Outreach draft not found.", status.HTTP_404_NOT_FOUND, "draft_not_found")
        await self.db.delete(draft)
        await self.repo.log_activity(user.id, "outreach.delete", f"Deleted {draft.kind} outreach draft")
        await self.db.commit()
