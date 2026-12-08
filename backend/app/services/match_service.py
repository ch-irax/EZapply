import uuid
from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai_engine.embeddings.provider import cosine_similarity, generate_embedding
from app.ai_engine.matching.engine import MatchWeights, compute_match
from app.core.exceptions import AppError
from app.models.job import JobMatch
from app.models.user import User
from app.repositories.job_repository import JobRepository
from app.repositories.profile_repository import ProfileRepository
from app.schemas.match import MatchBreakdownResponse, MatchWeightsRequest


def _to_response(match: JobMatch, unknown_fields: list[str] | None = None) -> MatchBreakdownResponse:
    return MatchBreakdownResponse(
        id=match.id,
        jobId=match.job_listing_id,
        overall=match.overall_score,
        technical=match.technical_score,
        experience=match.experience_score,
        projects=match.project_score,
        education=match.education_score,
        keyword=match.keyword_score,
        semanticSimilarity=match.semantic_similarity,
        matchedSkills=list(match.matched_skills),
        missingSkills=list(match.missing_skills),
        unknownFields=unknown_fields or [],
        suggestions=list(match.suggestions),
        explanation=match.explanation,
        weights=dict(match.weights_json),
        updatedAt=match.updated_at,
    )


class MatchService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.profile_repo = ProfileRepository(db)
        self.job_repo = JobRepository(db)

    async def compute_and_save(
        self,
        user: User,
        job_id: uuid.UUID,
        weights_req: MatchWeightsRequest | None = None,
    ) -> MatchBreakdownResponse:
        profile = await self.profile_repo.get_profile_by_user_id(user.id)
        if profile is None:
            raise AppError("Career profile not found.", status.HTTP_404_NOT_FOUND, "profile_not_found")

        job = await self.job_repo.get_for_user(job_id, user.id)
        if job is None:
            raise AppError("Job listing not found.", status.HTTP_404_NOT_FOUND, "job_not_found")

        similarity: float | None = None
        if profile.embedding is not None and job.analysis is not None and job.analysis.embedding is not None:
            similarity = cosine_similarity(list(profile.embedding), list(job.analysis.embedding))
        else:
            p_emb = await generate_embedding(
                f"{profile.headline} {profile.summary} {' '.join(s.name for s in profile.skills)}"
            )
            j_emb = await generate_embedding(f"{job.title} {job.summary} {' '.join(job.skills or [])}")
            if p_emb is not None and j_emb is not None:
                profile.embedding = p_emb
                if job.analysis is not None:
                    job.analysis.embedding = j_emb
                similarity = cosine_similarity(p_emb, j_emb)

        weights = (
            MatchWeights(
                technical=weights_req.technical,
                projects=weights_req.projects,
                experience=weights_req.experience,
                education=weights_req.education,
                keyword=weights_req.keyword,
            )
            if weights_req
            else MatchWeights()
        )
        result = compute_match(profile, job, weights=weights, semantic_similarity=similarity)

        existing = (
            await self.db.execute(
                select(JobMatch).where(JobMatch.user_id == user.id, JobMatch.job_listing_id == job.id)
            )
        ).scalar_one_or_none()

        if existing is None:
            existing = JobMatch(
                user_id=user.id,
                job_listing_id=job.id,
                overall_score=result.overall,
                technical_score=result.technical,
                experience_score=result.experience,
                project_score=result.projects,
                education_score=result.education,
                keyword_score=result.keyword,
                semantic_similarity=result.semantic_similarity,
                matched_skills=result.matched_skills,
                missing_skills=result.missing_skills,
                suggestions=result.suggestions,
                explanation=result.explanation,
                weights_json=result.weights,
            )
            self.db.add(existing)
        else:
            existing.overall_score = result.overall
            existing.technical_score = result.technical
            existing.experience_score = result.experience
            existing.project_score = result.projects
            existing.education_score = result.education
            existing.keyword_score = result.keyword
            existing.semantic_similarity = result.semantic_similarity
            existing.matched_skills = result.matched_skills
            existing.missing_skills = result.missing_skills
            existing.suggestions = result.suggestions
            existing.explanation = result.explanation
            existing.weights_json = result.weights

        await self.db.commit()
        await self.db.refresh(existing)
        return _to_response(existing, unknown_fields=result.unknown_fields)

    async def get_match(self, user: User, job_id: uuid.UUID) -> MatchBreakdownResponse:
        job = await self.job_repo.get_for_user(job_id, user.id)
        if job is None:
            raise AppError("Job listing not found.", status.HTTP_404_NOT_FOUND, "job_not_found")

        existing = (
            await self.db.execute(
                select(JobMatch).where(JobMatch.user_id == user.id, JobMatch.job_listing_id == job.id)
            )
        ).scalar_one_or_none()

        if existing is None:
            return await self.compute_and_save(user, job_id)
        return _to_response(existing)

    async def list_matches(self, user: User) -> list[MatchBreakdownResponse]:
        stmt = select(JobMatch).where(JobMatch.user_id == user.id).order_by(JobMatch.overall_score.desc())
        rows = list((await self.db.execute(stmt)).scalars().all())
        return [_to_response(row) for row in rows]
