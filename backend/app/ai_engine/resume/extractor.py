import logging
import re
from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from app.ai_engine.config import get_ai_config
from app.ai_engine.prompts.registry import RESUME_EXTRACTION_PROMPT
from app.ai_engine.validators.safety import contains_prompt_injection, sanitize_untrusted_text, wrap_untrusted_block

logger = logging.getLogger(__name__)

KNOWN_SKILLS = [
    "Python",
    "TypeScript",
    "JavaScript",
    "React",
    "FastAPI",
    "PostgreSQL",
    "SQL",
    "Docker",
    "Kubernetes",
    "AWS",
    "Git",
    "CSS",
    "HTML",
    "Node.js",
    "Go",
    "Java",
    "Redis",
    "GraphQL",
    "Tailwind CSS",
    "Next.js",
]


class ExtractedExperience(BaseModel):
    title: str = Field(default="", max_length=160)
    company: str = Field(default="", max_length=160)
    summary: str = Field(default="", max_length=1000)


class ExtractedEducation(BaseModel):
    credential: str = Field(default="", max_length=160)
    school: str = Field(default="", max_length=160)


class ExtractedProject(BaseModel):
    name: str = Field(default="", max_length=160)
    summary: str = Field(default="", max_length=1000)


class ExtractedCertification(BaseModel):
    name: str = Field(default="", max_length=160)
    issuer: str = Field(default="", max_length=160)
    year: str = Field(default="", max_length=16)


class ExtractedResumeData(BaseModel):
    notice: str
    skills: list[str] = Field(default_factory=list)
    experience: list[ExtractedExperience] = Field(default_factory=list)
    education: list[ExtractedEducation] = Field(default_factory=list)
    projects: list[ExtractedProject] = Field(default_factory=list)
    certifications: list[ExtractedCertification] = Field(default_factory=list)
    prompt_injection_flagged: bool = False


def _deterministic_extract(raw_text: str, flagged: bool) -> ExtractedResumeData:
    lowered = raw_text.lower()
    skills = [skill for skill in KNOWN_SKILLS if re.search(rf"(?<!\w){re.escape(skill.lower())}(?!\w)", lowered)]

    experience: list[ExtractedExperience] = []
    education: list[ExtractedEducation] = []
    projects: list[ExtractedProject] = []

    for line in [ln.strip() for ln in raw_text.splitlines() if ln.strip()]:
        if any(k in line.lower() for k in ("b.tech", "b.s.", "m.s.", "bachelor", "master", "university", "college")):
            if len(education) < 4:
                education.append(ExtractedEducation(credential=line[:120], school="Extracted from resume text"))
        elif any(k in line.lower() for k in ("engineer", "developer", "intern", "manager", "architect")):
            if len(experience) < 5:
                experience.append(ExtractedExperience(title=line[:100], company="Extracted from resume text", summary=line[:240]))
        elif "project" in line.lower():
            if len(projects) < 4:
                projects.append(ExtractedProject(name=line[:100], summary=line[:240]))

    notice = (
        "Extracted using deterministic parser. Review and confirm all fields before applying to your profile."
    )
    return ExtractedResumeData(
        notice=notice,
        skills=skills,
        experience=experience,
        education=education,
        projects=projects,
        certifications=[],
        prompt_injection_flagged=flagged,
    )


async def extract_resume_structured(raw_text: str) -> ExtractedResumeData:
    safe_text = sanitize_untrusted_text(raw_text)
    flagged = contains_prompt_injection(safe_text)
    if flagged:
        logger.warning("Potential prompt injection pattern detected in uploaded resume text")

    config = get_ai_config()
    if not config.enabled or not safe_text:
        return _deterministic_extract(safe_text, flagged)

    client = AsyncOpenAI(
        api_key=config.api_key,
        timeout=config.timeout_seconds,
        max_retries=config.max_retries,
    )
    try:
        completion = await client.beta.chat.completions.parse(
            model=config.model,
            messages=[
                {"role": "system", "content": RESUME_EXTRACTION_PROMPT.system_prompt},
                {"role": "user", "content": wrap_untrusted_block("resume_text", safe_text)},
            ],
            response_format=ExtractedResumeData,
        )
        parsed = completion.choices[0].message.parsed
        if parsed is None:
            return _deterministic_extract(safe_text, flagged)
        parsed.prompt_injection_flagged = flagged
        if not parsed.notice:
            parsed.notice = "AI-extracted data requires user confirmation before applying to your profile."
        return parsed
    except Exception:
        logger.exception("AI resume extraction failed; falling back to deterministic parser")
        return _deterministic_extract(safe_text, flagged)
