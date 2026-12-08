import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.workflow import ActivityLog, OutreachDraft


class OutreachRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def list_for_user(self, user_id: uuid.UUID) -> list[OutreachDraft]:
        stmt = (
            select(OutreachDraft)
            .where(OutreachDraft.user_id == user_id)
            .options(selectinload(OutreachDraft.versions))
            .order_by(OutreachDraft.updated_at.desc())
        )
        return list((await self.db.execute(stmt)).scalars().all())

    async def get_for_user(self, draft_id: uuid.UUID, user_id: uuid.UUID) -> OutreachDraft | None:
        stmt = (
            select(OutreachDraft)
            .where(OutreachDraft.id == draft_id, OutreachDraft.user_id == user_id)
            .options(selectinload(OutreachDraft.versions), selectinload(OutreachDraft.approval))
        )
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def log_activity(self, user_id: uuid.UUID, event_type: str, summary: str) -> None:
        self.db.add(ActivityLog(user_id=user_id, event_type=event_type, summary=summary, metadata_json={}))
