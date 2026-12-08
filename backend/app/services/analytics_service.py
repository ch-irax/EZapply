from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.job import JobListing, JobMatch
from app.models.people import Contact
from app.models.user import NotificationPreference, User
from app.models.workflow import ActivityLog, Application, Approval, FollowUp, OutreachDraft
from app.schemas.analytics import (
    ActivityLogResponse,
    AnalyticsResponse,
    ConversionRates,
    FollowUpStats,
    MatchBandCount,
    NotificationSettingsSchema,
    PrivacySettingsSchema,
    StageCount,
    UserSettingsResponse,
)

STAGES: list[tuple[str, str]] = [
    ("discovered", "Discovered"),
    ("interested", "Interested"),
    ("ready", "Ready to Apply"),
    ("applied", "Applied"),
    ("recruiter_contacted", "Recruiter Contacted"),
    ("interview_scheduled", "Interview Scheduled"),
    ("interview_completed", "Interview Completed"),
    ("offer_received", "Offer Received"),
    ("rejected", "Rejected"),
    ("archived", "Archived"),
]


class AnalyticsService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_analytics(self, user: User) -> AnalyticsResponse:
        jobs = list((await self.db.execute(select(JobListing).where(JobListing.user_id == user.id))).scalars().all())
        matches = list((await self.db.execute(select(JobMatch).where(JobMatch.user_id == user.id))).scalars().all())
        apps = list((await self.db.execute(select(Application).where(Application.user_id == user.id))).scalars().all())
        contacts = list((await self.db.execute(select(Contact).where(Contact.user_id == user.id))).scalars().all())
        drafts = list((await self.db.execute(select(OutreachDraft).where(OutreachDraft.user_id == user.id))).scalars().all())
        approvals = list((await self.db.execute(select(Approval).where(Approval.user_id == user.id))).scalars().all())
        follow_ups = list((await self.db.execute(select(FollowUp).where(FollowUp.user_id == user.id))).scalars().all())

        stage_counts: dict[str, int] = {stage: 0 for stage, _ in STAGES}
        for app in apps:
            stage_counts[app.stage] = stage_counts.get(app.stage, 0) + 1

        by_stage = [StageCount(stage=stage, label=label, count=stage_counts[stage]) for stage, label in STAGES]

        interviews = stage_counts["interview_scheduled"] + stage_counts["interview_completed"]
        offers = stage_counts["offer_received"]
        applied_pool = (
            stage_counts["applied"]
            + stage_counts["recruiter_contacted"]
            + interviews
            + offers
            + stage_counts["rejected"]
        )
        applied_to_interview = round((interviews / applied_pool) * 100, 1) if applied_pool > 0 else 0.0
        interview_to_offer = round((offers / interviews) * 100, 1) if interviews > 0 else 0.0

        approved_count = sum(
            1 for a in approvals if a.status in {"APPROVED", "USER_ACTION_REQUIRED", "COMPLETED"}
        )
        approval_rate = round((approved_count / len(approvals)) * 100, 1) if approvals else 0.0

        today = datetime.now(timezone.utc).date()
        completed_fu = sum(1 for f in follow_ups if f.completed)
        overdue_fu = sum(1 for f in follow_ups if not f.completed and f.due_on < today)
        upcoming_fu = sum(1 for f in follow_ups if not f.completed and f.due_on >= today)

        bands = [
            MatchBandCount(band="80-100", count=sum(1 for m in matches if m.overall_score >= 80)),
            MatchBandCount(band="60-79", count=sum(1 for m in matches if 60 <= m.overall_score < 80)),
            MatchBandCount(band="40-59", count=sum(1 for m in matches if 40 <= m.overall_score < 60)),
            MatchBandCount(band="Under 40", count=sum(1 for m in matches if m.overall_score < 40)),
        ]

        return AnalyticsResponse(
            jobsDiscovered=len(jobs),
            relevantJobs=sum(1 for m in matches if m.overall_score >= 70),
            savedJobs=sum(1 for j in jobs if j.is_saved),
            applicationsTotal=len(apps),
            recruiterContacts=len(contacts),
            outreachDrafts=len(drafts),
            interviews=interviews,
            offers=offers,
            approvalRate=approval_rate,
            conversionRates=ConversionRates(
                appliedToInterview=applied_to_interview,
                interviewToOffer=interview_to_offer,
            ),
            byStage=by_stage,
            followUps=FollowUpStats(upcoming=upcoming_fu, overdue=overdue_fu, completed=completed_fu),
            matchBands=bands,
        )

    async def list_activity(self, user: User, limit: int = 30) -> list[ActivityLogResponse]:
        stmt = (
            select(ActivityLog)
            .where(ActivityLog.user_id == user.id)
            .order_by(ActivityLog.created_at.desc())
            .limit(limit)
        )
        rows = list((await self.db.execute(stmt)).scalars().all())
        return [
            ActivityLogResponse(
                id=row.id,
                eventType=row.event_type,
                summary=row.summary,
                createdAt=row.created_at,
            )
            for row in rows
        ]

    async def get_settings(self, user: User) -> UserSettingsResponse:
        pref = (
            await self.db.execute(
                select(NotificationPreference).where(NotificationPreference.user_id == user.id)
            )
        ).scalar_one_or_none()
        if pref is None:
            pref = NotificationPreference(user_id=user.id)
            self.db.add(pref)
            await self.db.commit()
            await self.db.refresh(pref)

        return UserSettingsResponse(
            notifications=NotificationSettingsSchema(
                jobs=pref.jobs,
                followUps=pref.follow_ups,
                approvals=pref.approvals,
                productUpdates=pref.product_updates,
            ),
            privacy=PrivacySettingsSchema(
                retainDraftsInSession=pref.retain_drafts_in_session,
                shareUsagePreview=pref.share_usage_preview,
            ),
        )

    async def update_settings(self, user: User, payload: UserSettingsResponse) -> UserSettingsResponse:
        pref = (
            await self.db.execute(
                select(NotificationPreference).where(NotificationPreference.user_id == user.id)
            )
        ).scalar_one_or_none()
        if pref is None:
            pref = NotificationPreference(user_id=user.id)
            self.db.add(pref)

        pref.jobs = payload.notifications.jobs
        pref.follow_ups = payload.notifications.followUps
        pref.approvals = payload.notifications.approvals
        pref.product_updates = payload.notifications.productUpdates
        pref.retain_drafts_in_session = payload.privacy.retainDraftsInSession
        pref.share_usage_preview = payload.privacy.shareUsagePreview
        await self.db.commit()
        return await self.get_settings(user)
