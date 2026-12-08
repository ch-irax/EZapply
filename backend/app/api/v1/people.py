import uuid
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.auth import MessageResponse
from app.schemas.people import (
    CreateContactRequest,
    PeopleListResponse,
    PeopleProviderResponse,
    PersonResponse,
)
from app.services.people_service import PeopleService

router = APIRouter(prefix="/people", tags=["people"])


@router.get("/providers", response_model=list[PeopleProviderResponse])
async def list_providers(
    _: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[PeopleProviderResponse]:
    return PeopleService(db).get_providers()


@router.get("", response_model=PeopleListResponse)
async def list_people(
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None),
    company: str | None = Query(default=None, max_length=120),
    saved_only: bool = Query(default=False),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PeopleListResponse:
    return await PeopleService(db).list_contacts(
        current_user, q=q, category=category, company=company, saved_only=saved_only, limit=limit, offset=offset
    )


@router.post("", response_model=PersonResponse, status_code=status.HTTP_201_CREATED)
async def create_person(
    payload: CreateContactRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PersonResponse:
    return await PeopleService(db).create_contact(current_user, payload)


@router.get("/{person_id}", response_model=PersonResponse)
async def get_person(
    person_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PersonResponse:
    return await PeopleService(db).get_contact(current_user, person_id)


@router.post("/{person_id}/save", response_model=PersonResponse)
async def save_person(
    person_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PersonResponse:
    return await PeopleService(db).save_contact(current_user, person_id)


@router.delete("/{person_id}/save", response_model=PersonResponse)
async def unsave_person(
    person_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PersonResponse:
    return await PeopleService(db).unsave_contact(current_user, person_id)


@router.delete("/{person_id}", response_model=MessageResponse)
async def delete_person(
    person_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await PeopleService(db).delete_contact(current_user, person_id)
    return MessageResponse(message="Contact deleted.")
