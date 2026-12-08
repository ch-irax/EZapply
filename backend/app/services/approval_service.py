import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import quote
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import AppError
from app.models.job import JobListing
from app.models.people import Contact
from app.models.user import User
from app.models.workflow import ActivityLog, Approval, OutreachDraft
from app.schemas.approval import (
    ApprovalResponse,
    PrepareActionResponse,
    SubmitApprovalRequest,
)
from app.services.outreach_service import compute_content_hash


def _as_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


class ApprovalService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def _load_context(
        self, approval: Approval
    ) -> tuple[OutreachDraft, Contact | None, JobListing | None]:
        draft = (
            await self.db.execute(select(OutreachDraft).where(OutreachDraft.id == approval.draft_id))
        ).scalar_one()
        contact = (
            (await self.db.execute(select(Contact).where(Contact.id == draft.contact_id))).scalar_one_or_none()
            if draft.contact_id
            else None
        )
        job = (
            (await self.db.execute(select(JobListing).where(JobListing.id == draft.job_listing_id))).scalar_one_or_none()
            if draft.job_listing_id
            else None
        )
        return draft, contact, job

    def _build_destination_url(self, draft: OutreachDraft, contact: Contact | None) -> str:
        if draft.channel == "email":
            recipient = contact.public_contact_info if (contact and contact.public_contact_info and "@" in contact.public_contact_info) else ""
            return f"mailto:{recipient}?subject={quote(draft.subject)}&body={quote(draft.body)}"
        if contact and contact.public_profile_url:
            return contact.public_profile_url
        return "https://www.linkedin.com/"

    def _to_response(
        self,
        approval: Approval,
        draft: OutreachDraft,
        contact: Contact | None,
        job: JobListing | None,
    ) -> ApprovalResponse:
        return ApprovalResponse(
            id=approval.id,
            draftId=approval.draft_id,
            contactId=approval.contact_id,
            actionType=approval.action_type,
            channel=draft.channel,
            contentVersion=approval.content_version,
            contentHash=approval.content_hash,
            status=approval.status,
            subject=draft.subject,
            body=draft.body,
            personName=contact.name if contact else "No recipient selected",
            company=contact.company if contact else (job.company if job else "No company"),
            roleTitle=job.title if job else "No role selected",
            destinationUrl=approval.destination_url,
            decidedAt=approval.decided_at,
            completedAt=approval.completed_at,
            expiresAt=approval.expires_at,
            createdAt=approval.created_at,
        )

    async def list_approvals(self, user: User, status_filter: str | None = None) -> list[ApprovalResponse]:
        stmt = select(Approval).where(Approval.user_id == user.id).order_by(Approval.created_at.desc())
        if status_filter:
            stmt = stmt.where(Approval.status == status_filter)
        approvals = list((await self.db.execute(stmt)).scalars().all())

        results: list[ApprovalResponse] = []
        for approval in approvals:
            draft, contact, job = await self._load_context(approval)
            results.append(self._to_response(approval, draft, contact, job))
        return results

    async def submit_for_approval(self, user: User, payload: SubmitApprovalRequest) -> ApprovalResponse:
        draft = (
            await self.db.execute(
                select(OutreachDraft)
                .where(OutreachDraft.id == payload.draftId, OutreachDraft.user_id == user.id)
                .options(selectinload(OutreachDraft.approval))
            )
        ).scalar_one_or_none()
        if draft is None:
            raise AppError("Outreach draft not found.", status.HTTP_404_NOT_FOUND, "draft_not_found")
        if draft.approval is not None:
            raise AppError("An approval record already exists for this draft.", status.HTTP_409_CONFLICT, "approval_exists")

        now = datetime.now(timezone.utc)
        approval = Approval(
            user_id=user.id,
            draft_id=draft.id,
            contact_id=draft.contact_id,
            action_type=draft.kind,
            content_version=draft.current_version,
            content_hash=compute_content_hash(draft.subject, draft.body),
            status="PENDING_APPROVAL",
            expires_at=now + timedelta(hours=payload.expiresInHours),
        )
        self.db.add(approval)
        self.db.add(
            ActivityLog(
                user_id=user.id,
                event_type="approval.submit",
                summary=f"Submitted {draft.kind} draft for approval",
                metadata_json={},
            )
        )
        await self.db.commit()
        await self.db.refresh(approval)
        loaded_draft, contact, job = await self._load_context(approval)
        return self._to_response(approval, loaded_draft, contact, job)

    async def _get_owned_approval(self, user: User, approval_id: uuid.UUID) -> Approval:
        approval = (
            await self.db.execute(
                select(Approval).where(Approval.id == approval_id, Approval.user_id == user.id)
            )
        ).scalar_one_or_none()
        if approval is None:
            raise AppError("Approval record not found.", status.HTTP_404_NOT_FOUND, "approval_not_found")

        now = datetime.now(timezone.utc)
        if approval.expires_at and _as_utc(approval.expires_at) <= now and approval.status in {
            "PENDING_APPROVAL",
            "APPROVED",
            "USER_ACTION_REQUIRED",
        }:
            approval.status = "EXPIRED"
            await self.db.commit()
        return approval

    async def approve(self, user: User, approval_id: uuid.UUID) -> ApprovalResponse:
        approval = await self._get_owned_approval(user, approval_id)
        if approval.status != "PENDING_APPROVAL":
            raise AppError("Only pending approvals can be approved.", status.HTTP_400_BAD_REQUEST, "invalid_transition")

        draft, contact, job = await self._load_context(approval)
        approval.status = "APPROVED"
        approval.content_version = draft.current_version
        approval.content_hash = compute_content_hash(draft.subject, draft.body)
        approval.destination_url = self._build_destination_url(draft, contact)
        approval.decided_at = datetime.now(timezone.utc)
        self.db.add(
            ActivityLog(
                user_id=user.id,
                event_type="approval.approve",
                summary=f"Approved {approval.action_type} draft (v{approval.content_version})",
                metadata_json={},
            )
        )
        await self.db.commit()
        await self.db.refresh(approval)
        return self._to_response(approval, draft, contact, job)

    async def reject(self, user: User, approval_id: uuid.UUID) -> ApprovalResponse:
        approval = await self._get_owned_approval(user, approval_id)
        if approval.status != "PENDING_APPROVAL":
            raise AppError("Only pending approvals can be rejected.", status.HTTP_400_BAD_REQUEST, "invalid_transition")

        draft, contact, job = await self._load_context(approval)
        approval.status = "REJECTED"
        approval.decided_at = datetime.now(timezone.utc)
        self.db.add(
            ActivityLog(
                user_id=user.id,
                event_type="approval.reject",
                summary=f"Rejected {approval.action_type} draft",
                metadata_json={},
            )
        )
        await self.db.commit()
        await self.db.refresh(approval)
        return self._to_response(approval, draft, contact, job)

    async def prepare_action(self, user: User, approval_id: uuid.UUID) -> PrepareActionResponse:
        approval = await self._get_owned_approval(user, approval_id)
        if approval.status not in {"APPROVED", "USER_ACTION_REQUIRED"}:
            raise AppError(
                "Approval must be in APPROVED state before preparing manual action.",
                status.HTTP_400_BAD_REQUEST,
                "approval_required",
            )

        draft, contact, _ = await self._load_context(approval)
        current_hash = compute_content_hash(draft.subject, draft.body)
        if current_hash != approval.content_hash or draft.current_version != approval.content_version:
            approval.status = "PENDING_APPROVAL"
            approval.decided_at = None
            await self.db.commit()
            raise AppError(
                "Draft content changed after approval; re-approval is required.",
                status.HTTP_409_CONFLICT,
                "approval_invalidated",
            )

        destination_url = approval.destination_url or self._build_destination_url(draft, contact)
        approval.status = "USER_ACTION_REQUIRED"
        approval.destination_url = destination_url
        await self.db.commit()

        return PrepareActionResponse(
            approvalId=approval.id,
            status=approval.status,
            channel=draft.channel,
            subject=draft.subject,
            body=draft.body,
            destinationUrl=destination_url,
            manualExecutionNotice="EZapply does not send messages automatically. Copy the approved content and complete the action manually.",
        )

    async def complete(self, user: User, approval_id: uuid.UUID) -> ApprovalResponse:
        approval = await self._get_owned_approval(user, approval_id)
        if approval.status not in {"APPROVED", "USER_ACTION_REQUIRED"}:
            raise AppError(
                "Only approved or user-action-required items can be marked completed.",
                status.HTTP_400_BAD_REQUEST,
                "invalid_transition",
            )

        draft, contact, job = await self._load_context(approval)
        approval.status = "COMPLETED"
        approval.completed_at = datetime.now(timezone.utc)
        self.db.add(
            ActivityLog(
                user_id=user.id,
                event_type="approval.complete",
                summary=f"User confirmed manual completion for {approval.action_type}",
                metadata_json={},
            )
        )
        await self.db.commit()
        await self.db.refresh(approval)
        return self._to_response(approval, draft, contact, job)
