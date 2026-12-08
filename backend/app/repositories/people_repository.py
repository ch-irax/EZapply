import uuid
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.people import Contact, SavedContact
from app.models.workflow import ActivityLog


class PeopleRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_for_user(self, contact_id: uuid.UUID, user_id: uuid.UUID) -> Contact | None:
        stmt = (
            select(Contact)
            .where(Contact.id == contact_id, Contact.user_id == user_id)
            .options(selectinload(Contact.sources), selectinload(Contact.saved_entries))
        )
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def list_contacts(
        self,
        user_id: uuid.UUID,
        *,
        q: str | None = None,
        category: str | None = None,
        company: str | None = None,
        saved_only: bool = False,
        limit: int = 20,
        offset: int = 0,
    ) -> tuple[list[Contact], int]:
        filters = [Contact.user_id == user_id]
        if category and category != "any":
            filters.append(Contact.category == category)
        if company and company != "any":
            filters.append(Contact.company.ilike(f"%{company.strip()}%"))
        if q and q.strip():
            term = f"%{q.strip()}%"
            filters.append(
                or_(
                    Contact.name.ilike(term),
                    Contact.role.ilike(term),
                    Contact.company.ilike(term),
                    Contact.location.ilike(term),
                )
            )
        if saved_only:
            saved_subq = select(SavedContact.contact_id).where(SavedContact.user_id == user_id)
            filters.append(Contact.id.in_(saved_subq))

        total = int((await self.db.execute(select(func.count()).select_from(Contact).where(*filters))).scalar_one())
        stmt = (
            select(Contact)
            .where(*filters)
            .options(selectinload(Contact.sources), selectinload(Contact.saved_entries))
            .order_by(Contact.relevance_score.desc(), Contact.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        items = list((await self.db.execute(stmt)).scalars().all())
        return items, total

    async def get_saved_entry(self, user_id: uuid.UUID, contact_id: uuid.UUID) -> SavedContact | None:
        stmt = select(SavedContact).where(SavedContact.user_id == user_id, SavedContact.contact_id == contact_id)
        return (await self.db.execute(stmt)).scalar_one_or_none()

    async def log_activity(self, user_id: uuid.UUID, event_type: str, summary: str) -> None:
        self.db.add(ActivityLog(user_id=user_id, event_type=event_type, summary=summary, metadata_json={}))
