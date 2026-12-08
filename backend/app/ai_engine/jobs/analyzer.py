import html
import logging
import re
from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from app.ai_engine.config import get_ai_config
from app.ai_engine.prompts.registry import JOB_ANALYSIS_PROMPT
from app.ai_engine.resume.extractor import KNOWN_SKILLS
from app.ai_engine.validators.safety import contains_prompt_injection, sanitize_untrusted_text, wrap_untrusted_block

logger = logging.getLogger(__name__)

TOOLS_KEYWORDS = ["Docker", "Kubernetes", "AWS", "Git", "PostgreSQL", "Redis", "GraphQL", "Tailwind CSS"]


class AnalyzedJobDescription(BaseModel):
    title: str = Field(default="Open Role", max_length=200)
    company: str = Field(default="Unknown Company", max_length=160)
    location: str = Field(default="Remote", max_length=160)
    workplace: str = Field(default="remote")
    employment_type: str = Field(default="full-time")
    experience_label: str = Field(default="", max_length=80)
    years_required: int = Field(default=0, ge=0, le=30)
    salary: str | None = Field(default=None, max_length=120)
    summary: str = Field(default="", max_length=2000)
    responsibilities: list[str] = Field(default_factory=list)
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    tools: list[str] = Field(default_factory=list)
    education_requirements: list[str] = Field(default_factory=list)
    traceable_spans: dict[str, list[str]] = Field(default_factory=dict)
    prompt_injection_flagged: bool = False


def strip_html_to_text(raw: str) -> str:
    no_scripts = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", raw, flags=re.IGNORECASE | re.DOTALL)
    no_tags = re.sub(r"<[^>]+>", "\n", no_scripts)
    unescaped = html.unescape(no_tags)
    lines = [re.sub(r"\s+", " ", line).strip() for line in unescaped.splitlines()]
    return "\n".join(line for line in lines if line)


def _deterministic_analyze(
    text: str,
    *,
    title_hint: str | None = None,
    company_hint: str | None = None,
    location_hint: str | None = None,
    flagged: bool = False,
) -> AnalyzedJobDescription:
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    title = title_hint or (lines[0][:200] if lines else "Open Role")
    company = company_hint or "Unknown Company"
    location = location_hint or "Remote"

    lowered = text.lower()
    if "hybrid" in lowered:
        workplace = "hybrid"
    elif "on-site" in lowered or "onsite" in lowered:
        workplace = "onsite"
    else:
        workplace = "remote"

    if "internship" in lowered:
        employment_type = "internship"
    elif "contract" in lowered:
        employment_type = "contract"
    elif "part-time" in lowered:
        employment_type = "part-time"
    else:
        employment_type = "full-time"

    years_match = re.search(r"(\d+)\s*\+?\s*years?", lowered)
    years_required = min(30, int(years_match.group(1))) if years_match else 0
    experience_label = f"{years_required}+ years" if years_required > 0 else "Not specified"

    salary_match = re.search(r"(\$|₹|€|£)\s?\d[\d,]*(?:\s*[-–]\s*(?:\$|₹|€|£)?\s?\d[\d,]*)?(?:\s*[kKlL])?", text)
    salary = salary_match.group(0).strip() if salary_match else None

    required_skills: list[str] = []
    preferred_skills: list[str] = []
    tools: list[str] = []
    education_requirements: list[str] = []
    responsibilities: list[str] = []
    spans: dict[str, list[str]] = {"skills": [], "experience": [], "education": []}

    for skill in KNOWN_SKILLS:
        if re.search(rf"(?<!\w){re.escape(skill.lower())}(?!\w)", lowered):
            required_skills.append(skill)
            if skill in TOOLS_KEYWORDS:
                tools.append(skill)

    for line in lines:
        ln_low = line.lower()
        if any(s.lower() in ln_low for s in required_skills) and len(spans["skills"]) < 5:
            spans["skills"].append(line[:240])
        if ("year" in ln_low or "experience" in ln_low) and len(spans["experience"]) < 4:
            spans["experience"].append(line[:240])
        if any(k in ln_low for k in ("b.tech", "b.s.", "bachelor", "master", "degree", "computer science")):
            education_requirements.append(line[:200])
            if len(spans["education"]) < 3:
                spans["education"].append(line[:240])
        if line.startswith(("-", "*", "•")) and len(responsibilities) < 8:
            responsibilities.append(line.lstrip("-*• ").strip()[:240])
        if "nice to have" in ln_low or "preferred" in ln_low:
            for skill in KNOWN_SKILLS:
                if skill.lower() in ln_low and skill not in preferred_skills:
                    preferred_skills.append(skill)

    summary = " ".join(lines[:3])[:500] if lines else ""
    return AnalyzedJobDescription(
        title=title,
        company=company,
        location=location,
        workplace=workplace,
        employment_type=employment_type,
        experience_label=experience_label,
        years_required=years_required,
        salary=salary,
        summary=summary,
        responsibilities=responsibilities,
        required_skills=required_skills,
        preferred_skills=preferred_skills,
        tools=tools,
        education_requirements=education_requirements[:5],
        traceable_spans=spans,
        prompt_injection_flagged=flagged,
    )


async def analyze_job_description(
    raw_text: str,
    *,
    title_hint: str | None = None,
    company_hint: str | None = None,
    location_hint: str | None = None,
) -> AnalyzedJobDescription:
    plain_text = strip_html_to_text(raw_text) if "<" in raw_text and ">" in raw_text else raw_text
    safe_text = sanitize_untrusted_text(plain_text)
    flagged = contains_prompt_injection(safe_text)
    if flagged:
        logger.warning("Potential prompt injection pattern detected in job description")

    config = get_ai_config()
    if not config.enabled or not safe_text:
        return _deterministic_analyze(
            safe_text,
            title_hint=title_hint,
            company_hint=company_hint,
            location_hint=location_hint,
            flagged=flagged,
        )

    client = AsyncOpenAI(
        api_key=config.api_key,
        timeout=config.timeout_seconds,
        max_retries=config.max_retries,
    )
    try:
        completion = await client.beta.chat.completions.parse(
            model=config.model,
            messages=[
                {"role": "system", "content": JOB_ANALYSIS_PROMPT.system_prompt},
                {"role": "user", "content": wrap_untrusted_block("job_description", safe_text)},
            ],
            response_format=AnalyzedJobDescription,
        )
        parsed = completion.choices[0].message.parsed
        if parsed is None:
            return _deterministic_analyze(
                safe_text,
                title_hint=title_hint,
                company_hint=company_hint,
                location_hint=location_hint,
                flagged=flagged,
            )
        parsed.prompt_injection_flagged = flagged
        if title_hint:
            parsed.title = title_hint
        if company_hint:
            parsed.company = company_hint
        if location_hint:
            parsed.location = location_hint
        return parsed
    except Exception:
        logger.exception("AI job analysis failed; falling back to deterministic parser")
        return _deterministic_analyze(
            safe_text,
            title_hint=title_hint,
            company_hint=company_hint,
            location_hint=location_hint,
            flagged=flagged,
        )
