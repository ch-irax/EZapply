import uuid
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.profile import CareerProfile, Certification, JobPreference, Project, Resume, ResumeSkill
from app.models.workflow import ActivityLog


class ProfileRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_profile_by_user_id(self, user_id: uuid.UUID) -> CareerProfile | None:
        stmt = (
            select(CareerProfile)
            .where(CareerProfile.user_id == user_id)
            .options(
                selectinload(CareerProfile.skills),
                selectinload(CareerProfile.projects),
                selectinload(CareerProfile.certifications),
                selectinload(CareerProfile.job_preference),
            )
        )
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def replace_skills(self, profile_id: uuid.UUID, skills: list[str]) -> None:
        await self.db.execute(delete(ResumeSkill).where(ResumeSkill.career_profile_id == profile_id))
        seen: set[str] = set()
        for skill in skills:
            cleaned = skill.strip()
            normalized = cleaned.lower()
            if not cleaned or normalized in seen:
                continue
            seen.add(normalized)
            self.db.add(
                ResumeSkill(
                    career_profile_id=profile_id,
                    name=cleaned,
                    normalized_name=normalized,
                )
            )

    async def replace_projects(self, profile_id: uuid.UUID, projects: list[dict]) -> None:
        await self.db.execute(delete(Project).where(Project.career_profile_id == profile_id))
        for item in projects:
            self.db.add(
                Project(
                    career_profile_id=profile_id,
                    name=item["name"],
                    summary=item["summary"],
                    url=item.get("url", ""),
                )
            )

    async def replace_certifications(self, profile_id: uuid.UUID, certifications: list[dict]) -> None:
        await self.db.execute(delete(Certification).where(Certification.career_profile_id == profile_id))
        for item in certifications:
            self.db.add(
                Certification(
                    career_profile_id=profile_id,
                    name=item["name"],
                    issuer=item["issuer"],
                    year=item["year"],
                )
            )

    async def upsert_preferences(
        self,
        profile_id: uuid.UUID,
        *,
        roles: list[str],
        locations: list[str],
        employment_types: list[str],
        salary_note: str,
    ) -> None:
        result = await self.db.execute(select(JobPreference).where(JobPreference.career_profile_id == profile_id))
        pref = result.scalar_one_or_none()
        if pref is None:
            self.db.add(
                JobPreference(
                    career_profile_id=profile_id,
                    roles=roles,
                    locations=locations,
                    employment_types=employment_types,
                    salary_note=salary_note,
                )
            )
        else:
            pref.roles = roles
            pref.locations = locations
            pref.employment_types = employment_types
            pref.salary_note = salary_note

    async def log_activity(self, user_id: uuid.UUID, event_type: str, summary: str) -> None:
        self.db.add(ActivityLog(user_id=user_id, event_type=event_type, summary=summary, metadata_json={}))

    async def list_resumes(self, user_id: uuid.UUID) -> list[Resume]:
        stmt = select(Resume).where(Resume.user_id == user_id).order_by(Resume.created_at.desc())
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_resume_for_user(self, resume_id: uuid.UUID, user_id: uuid.UUID) -> Resume | None:
        stmt = select(Resume).where(Resume.id == resume_id, Resume.user_id == user_id)
        result = await self.db.execute(stmt)
        return result.scalar_one_or_none()

    async def next_resume_version(self, user_id: uuid.UUID) -> int:
        stmt = select(func.coalesce(func.max(Resume.version_number), 0)).where(Resume.user_id == user_id)
        result = await self.db.execute(stmt)
        return int(result.scalar_one()) + 1
