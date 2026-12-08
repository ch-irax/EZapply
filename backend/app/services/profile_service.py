from fastapi import status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError
from app.models.profile import CareerProfile
from app.models.user import User
from app.repositories.profile_repository import ProfileRepository
from app.schemas.profile import (
    CareerProfilePayload,
    CareerProfileResponse,
    CertificationItemSchema,
    JobPreferencesSchema,
    ProfileLinksSchema,
    ProjectItemSchema,
)


def _to_response(profile: CareerProfile) -> CareerProfileResponse:
    links = profile.links_json or {}
    pref = profile.job_preference
    return CareerProfileResponse(
        id=profile.id,
        firstName=profile.first_name,
        lastName=profile.last_name,
        headline=profile.headline,
        email=profile.email,
        phone=profile.phone,
        location=profile.location,
        summary=profile.summary,
        yearsOfExperience=profile.years_of_experience,
        skills=[s.name for s in profile.skills],
        education=list(profile.education_json or []),
        experience=list(profile.experience_json or []),
        projects=[
            ProjectItemSchema(id=str(p.id), name=p.name, summary=p.summary, url=p.url)
            for p in profile.projects
        ],
        certifications=[
            CertificationItemSchema(id=str(c.id), name=c.name, issuer=c.issuer, year=c.year)
            for c in profile.certifications
        ],
        links=ProfileLinksSchema(
            linkedin=str(links.get("linkedin", "")),
            github=str(links.get("github", "")),
            portfolio=str(links.get("portfolio", "")),
        ),
        preferences=JobPreferencesSchema(
            roles=list(pref.roles) if pref else [],
            locations=list(pref.locations) if pref else [],
            employmentTypes=list(pref.employment_types) if pref else [],
            salaryNote=pref.salary_note if pref else "",
        ),
        updatedAt=profile.updated_at,
    )


class ProfileService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = ProfileRepository(db)

    async def get_profile(self, user: User) -> CareerProfileResponse:
        profile = await self.repo.get_profile_by_user_id(user.id)
        if profile is None:
            raise AppError("Career profile not found.", status.HTTP_404_NOT_FOUND, "profile_not_found")
        return _to_response(profile)

    async def update_profile(self, user: User, payload: CareerProfilePayload) -> CareerProfileResponse:
        profile = await self.repo.get_profile_by_user_id(user.id)
        if profile is None:
            raise AppError("Career profile not found.", status.HTTP_404_NOT_FOUND, "profile_not_found")

        profile.first_name = payload.firstName.strip()
        profile.last_name = payload.lastName.strip()
        profile.headline = payload.headline.strip()
        profile.email = str(payload.email).lower()
        profile.phone = payload.phone.strip()
        profile.location = payload.location.strip()
        profile.summary = payload.summary.strip()
        profile.years_of_experience = payload.yearsOfExperience
        profile.education_json = [item.model_dump() for item in payload.education]
        profile.experience_json = [item.model_dump() for item in payload.experience]
        profile.links_json = payload.links.model_dump()

        user.name = f"{profile.first_name} {profile.last_name}".strip()

        await self.repo.replace_skills(profile.id, payload.skills)
        await self.repo.replace_projects(profile.id, [p.model_dump() for p in payload.projects])
        await self.repo.replace_certifications(profile.id, [c.model_dump() for c in payload.certifications])
        await self.repo.upsert_preferences(
            profile.id,
            roles=payload.preferences.roles,
            locations=payload.preferences.locations,
            employment_types=list(payload.preferences.employmentTypes),
            salary_note=payload.preferences.salaryNote.strip(),
        )
        await self.repo.log_activity(user.id, "profile.update", "Updated career profile")
        await self.db.commit()

        # Expire & reload relationships cleanly
        self.db.expire(profile)
        updated = await self.repo.get_profile_by_user_id(user.id)
        assert updated is not None
        return _to_response(updated)
