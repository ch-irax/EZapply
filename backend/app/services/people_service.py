import uuid
from datetime import datetime, timezone
from fastapi import status
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_engine.people.scorer import score_contact_relevance
from app.core.exceptions import AppError
from app.integrations.people_providers import list_people_providers
from app.models.people import Contact, ContactSource, SavedContact
from app.models.user import User
from app.repositories.people_repository import PeopleRepository
from app.schemas.people import (
    ContactSourceResponse,
    CreateContactRequest,
    PeopleListResponse,
    PeopleProviderResponse,
    PersonResponse,
)
from app.utils.ssrf import validate_public_url


def _to_response(contact: Contact, user_id: uuid.UUID) -> PersonResponse:
    is_saved = any(entry.user_id == user_id for entry in contact.saved_entries)
    return PersonResponse(
        id=contact.id,
        name=contact.name,
        role=contact.role,
        category=contact.category,
        company=contact.company,
        location=contact.location,
        publicProfileUrl=contact.public_profile_url,
        publicContactInfo=contact.public_contact_info,
        relevance=contact.relevance_score,
        relevanceNote=contact.relevance_note,
        saved=is_saved,
        sources=[
            ContactSourceResponse(
                providerName=s.provider_name,
                sourceUrl=s.source_url,
                verifiedAt=s.verified_at,
            )
            for s in contact.sources
        ],
        createdAt=contact.created_at,
    )


class PeopleService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = PeopleRepository(db)

    def get_providers(self) -> list[PeopleProviderResponse]:
        return [
            PeopleProviderResponse(id=p.id, name=p.name, available=p.available, note=p.note)
            for p in list_people_providers()
        ]

    async def create_contact(self, user: User, payload: CreateContactRequest) -> PersonResponse:
        profile_url = validate_public_url(payload.publicProfileUrl) if payload.publicProfileUrl else None
        source_url = validate_public_url(payload.sourceUrl) if payload.sourceUrl else None

        score, note = score_contact_relevance(
            payload.category, payload.role, payload.company, payload.targetCompany
        )
        contact = Contact(
            user_id=user.id,
            name=payload.name.strip(),
            role=payload.role.strip(),
            category=payload.category,
            company=payload.company.strip(),
            location=payload.location.strip(),
            public_profile_url=profile_url,
            public_contact_info=payload.publicContactInfo.strip() if payload.publicContactInfo else None,
            relevance_score=score,
            relevance_note=note,
        )
        self.db.add(contact)
        await self.db.flush()

        self.db.add(
            ContactSource(
                contact_id=contact.id,
                provider_name=payload.providerName.strip(),
                source_url=source_url,
                verified_at=datetime.now(timezone.utc),
            )
        )
        await self.repo.log_activity(user.id, "people.create", f"Added contact {contact.name} at {contact.company}")
        await self.db.commit()

        loaded = await self.repo.get_for_user(contact.id, user.id)
        assert loaded is not None
        return _to_response(loaded, user.id)

    async def list_contacts(
        self,
        user: User,
        *,
        q: str | None,
        category: str | None,
        company: str | None,
        saved_only: bool,
        limit: int,
        offset: int,
    ) -> PeopleListResponse:
        items, total = await self.repo.list_contacts(
            user.id,
            q=q,
            category=category,
            company=company,
            saved_only=saved_only,
            limit=limit,
            offset=offset,
        )
        return PeopleListResponse(
            items=[_to_response(item, user.id) for item in items],
            total=total,
            limit=limit,
            offset=offset,
        )

    async def get_contact(self, user: User, contact_id: uuid.UUID) -> PersonResponse:
        contact = await self.repo.get_for_user(contact_id, user.id)
        if contact is None:
            raise AppError("Contact not found.", status.HTTP_404_NOT_FOUND, "contact_not_found")
        return _to_response(contact, user.id)

    async def save_contact(self, user: User, contact_id: uuid.UUID) -> PersonResponse:
        contact = await self.repo.get_for_user(contact_id, user.id)
        if contact is None:
            raise AppError("Contact not found.", status.HTTP_404_NOT_FOUND, "contact_not_found")
        existing = await self.repo.get_saved_entry(user.id, contact_id)
        if existing is None:
            self.db.add(SavedContact(user_id=user.id, contact_id=contact_id))
            await self.repo.log_activity(user.id, "people.save", f"Saved contact {contact.name}")
            await self.db.commit()
            self.db.expire(contact)
            contact = await self.repo.get_for_user(contact_id, user.id)
            assert contact is not None
        return _to_response(contact, user.id)

    async def unsave_contact(self, user: User, contact_id: uuid.UUID) -> PersonResponse:
        contact = await self.repo.get_for_user(contact_id, user.id)
        if contact is None:
            raise AppError("Contact not found.", status.HTTP_404_NOT_FOUND, "contact_not_found")
        existing = await self.repo.get_saved_entry(user.id, contact_id)
        if existing is not None:
            await self.db.delete(existing)
            await self.db.commit()
            self.db.expire(contact)
            contact = await self.repo.get_for_user(contact_id, user.id)
            assert contact is not None
        return _to_response(contact, user.id)

    async def delete_contact(self, user: User, contact_id: uuid.UUID) -> None:
        contact = await self.repo.get_for_user(contact_id, user.id)
        if contact is None:
            raise AppError("Contact not found.", status.HTTP_404_NOT_FOUND, "contact_not_found")
        await self.db.delete(contact)
        await self.repo.log_activity(user.id, "people.delete", f"Deleted contact {contact.name}")
        await self.db.commit()
