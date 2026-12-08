import re
from dataclasses import dataclass
from app.models.job import JobListing
from app.models.profile import CareerProfile


@dataclass(frozen=True)
class MatchWeights:
    technical: float = 0.35
    projects: float = 0.20
    experience: float = 0.20
    education: float = 0.10
    keyword: float = 0.15

    def normalized(self) -> "MatchWeights":
        total = self.technical + self.projects + self.experience + self.education + self.keyword
        if total <= 0:
            return MatchWeights()
        return MatchWeights(
            technical=self.technical / total,
            projects=self.projects / total,
            experience=self.experience / total,
            education=self.education / total,
            keyword=self.keyword / total,
        )

    def as_dict(self) -> dict[str, float]:
        return {
            "technical": round(self.technical, 4),
            "projects": round(self.projects, 4),
            "experience": round(self.experience, 4),
            "education": round(self.education, 4),
            "keyword": round(self.keyword, 4),
        }


@dataclass
class MatchResult:
    overall: int
    technical: int
    experience: int
    projects: int
    education: int
    keyword: int
    semantic_similarity: float | None
    matched_skills: list[str]
    missing_skills: list[str]
    unknown_fields: list[str]
    suggestions: list[str]
    explanation: str
    weights: dict[str, float]


def _clamp(value: float) -> int:
    return max(0, min(100, round(value)))


def _tokenize(text: str) -> set[str]:
    return {tok for tok in re.findall(r"[a-z0-9]{3,}", text.lower())}


def compute_match(
    profile: CareerProfile,
    job: JobListing,
    *,
    weights: MatchWeights | None = None,
    semantic_similarity: float | None = None,
) -> MatchResult:
    w = (weights or MatchWeights()).normalized()
    unknown_fields: list[str] = []

    profile_skills = [s.name for s in profile.skills]
    known_lower = {s.lower() for s in profile_skills}
    job_skills = list(job.skills or [])

    if not profile_skills:
        unknown_fields.append("skills")
    if not profile.projects:
        unknown_fields.append("projects")
    if not (profile.education_json or []):
        unknown_fields.append("education")

    if not job_skills:
        matched_skills: list[str] = []
        missing_skills: list[str] = []
        technical = 50
    elif not profile_skills:
        matched_skills = []
        missing_skills = []
        technical = 40
    else:
        matched_skills = [s for s in job_skills if s.lower() in known_lower]
        missing_skills = [s for s in job_skills if s.lower() not in known_lower]
        technical = _clamp((len(matched_skills) / len(job_skills)) * 100)

    required_years = job.years_required
    if required_years <= 0:
        experience = 100
    elif profile.years_of_experience >= required_years:
        experience = 100
    else:
        experience = _clamp(max(30, (profile.years_of_experience / required_years) * 100))

    if not profile.projects:
        projects = 40
    elif not job_skills:
        projects = 55
    else:
        project_text = " ".join(f"{p.name} {p.summary}" for p in profile.projects).lower()
        hits = sum(1 for s in job_skills if s.lower() in project_text)
        projects = _clamp((hits / len(job_skills)) * 100)

    education_reqs = job.analysis.education_requirements if job.analysis else []
    if not (profile.education_json or []):
        education = 40
    elif not education_reqs:
        education = 90
    else:
        edu_text = " ".join(
            f"{e.get('credential', '')} {e.get('school', '')}" for e in (profile.education_json or [])
        ).lower()
        req_tokens = _tokenize(" ".join(education_reqs))
        edu_tokens = _tokenize(edu_text)
        overlap = len(req_tokens & edu_tokens)
        education = 95 if overlap > 0 else 70

    profile_text = " ".join(
        [
            profile.headline,
            profile.summary,
            " ".join(profile_skills),
            " ".join(f"{p.name} {p.summary}" for p in profile.projects),
        ]
    )
    job_text = " ".join([job.title, job.summary, " ".join(job.responsibilities or []), " ".join(job_skills)])
    p_tokens = _tokenize(profile_text)
    j_tokens = _tokenize(job_text)
    if j_tokens and p_tokens:
        keyword_overlap = len(p_tokens & j_tokens) / len(j_tokens)
        keyword = _clamp(min(100, keyword_overlap * 180))
    else:
        keyword = 40

    if semantic_similarity is not None:
        keyword = _clamp(0.6 * keyword + 0.4 * (semantic_similarity * 100))

    overall = _clamp(
        technical * w.technical
        + projects * w.projects
        + experience * w.experience
        + education * w.education
        + keyword * w.keyword
    )

    suggestions: list[str] = []
    if unknown_fields:
        suggestions.append(
            f"Complete your profile sections ({', '.join(unknown_fields)}) so EZapply does not treat missing profile data as a gap."
        )
    for skill in missing_skills[:3]:
        suggestions.append(f"Add {skill} to a project or experience entry if you have worked with it.")
    if required_years > 0 and profile.years_of_experience < required_years:
        suggestions.append(
            f"This role asks for {required_years}+ years while your profile lists {profile.years_of_experience}; highlight relevant project depth."
        )
    if not suggestions:
        suggestions.append("Strong alignment across listed requirements. Review responsibilities before drafting outreach.")

    explanation = (
        f"Weighted score: technical skills ({technical}, weight {round(w.technical * 100)}%), "
        f"projects ({projects}, weight {round(w.projects * 100)}%), "
        f"experience ({experience}, weight {round(w.experience * 100)}%), "
        f"education ({education}, weight {round(w.education * 100)}%), "
        f"keyword relevance ({keyword}, weight {round(w.keyword * 100)}%)."
    )
    if unknown_fields:
        explanation += f" Unfilled profile sections ({', '.join(unknown_fields)}) were scored neutrally as unknown rather than confirmed missing."

    return MatchResult(
        overall=overall,
        technical=technical,
        experience=experience,
        projects=projects,
        education=education,
        keyword=keyword,
        semantic_similarity=semantic_similarity,
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        unknown_fields=unknown_fields,
        suggestions=suggestions,
        explanation=explanation,
        weights=w.as_dict(),
    )
