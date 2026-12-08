import logging
from openai import AsyncOpenAI
from pydantic import BaseModel, Field

from app.ai_engine.config import get_ai_config
from app.ai_engine.prompts.registry import OUTREACH_GENERATION_PROMPT
from app.ai_engine.validators.safety import wrap_untrusted_block

logger = logging.getLogger(__name__)

EMAIL_KINDS = {"application_email", "follow_up", "thank_you"}

ASKS: dict[str, list[str]] = {
    "connection": [
        "If you are open to it, I would value connecting here.",
        "I am not asking for a referral in this note—just hoping to connect and follow your team's work.",
    ],
    "recruiter": [
        "If this role is still active, I would appreciate sharing a brief summary of my relevant background.",
        "Could you confirm whether this position is still open and what the team is prioritizing most?",
    ],
    "hr": [
        "I am writing to ask about the review timeline for this role and whether my background aligns.",
        "If there is a preferred process for introducing my background to the hiring team, I will follow it.",
    ],
    "referral": [
        "If you feel comfortable after reviewing my background, I would be grateful for a referral; no pressure at all if not.",
        "I would appreciate any perspective on the team, and only ask for a referral if it feels reasonable.",
    ],
    "application_email": [
        "I am applying for this role and have kept this note brief. My resume is attached when I send this from my mail client.",
        "My background aligns closely with the responsibilities listed, and I would be glad to share a walkthrough.",
    ],
    "follow_up": [
        "I am following up once in case my earlier note was buried. Happy to close the loop if timing has shifted.",
        "Checking in a single time on my application; let me know if any additional context would help.",
    ],
    "thank_you": [
        "Thank you for your time today. I appreciated learning more about the role and team.",
        "Thank you again for the conversation. Please let me know if I can clarify anything further.",
    ],
}


class GeneratedOutreach(BaseModel):
    subject: str = Field(default="", max_length=240)
    body: str = Field(min_length=20, max_length=4000)


def channel_for_kind(kind: str) -> str:
    return "email" if kind in EMAIL_KINDS else "linkedin"


def _deterministic_generate(
    *,
    kind: str,
    tone: str,
    variant: int,
    sender_name: str,
    sender_headline: str,
    sender_skills: list[str],
    recipient_name: str,
    company: str,
    role_title: str,
) -> GeneratedOutreach:
    first_name = recipient_name.split(" ")[0] if recipient_name.strip() else "there"
    greeting = f"{first_name} —" if tone == "concise" else f"Hello {first_name},"
    skills_snippet = ", ".join(sender_skills[:4])
    bg = f" ({sender_headline})" if sender_headline else ""
    skill_line = f" My recent work centers on {skills_snippet}." if skills_snippet else ""

    if tone == "concise":
        intro = f"I am {sender_name}{bg}, interested in {role_title} at {company}.{skill_line}"
    elif tone == "formal":
        intro = f"My name is {sender_name}{bg}, and I am writing regarding the {role_title} position at {company}.{skill_line}"
    else:
        intro = f"I am {sender_name}{bg}, looking closely at {role_title} at {company}.{skill_line}"

    asks = ASKS.get(kind, ASKS["connection"])
    ask = asks[variant % len(asks)]
    closing = f"Thank you for your time,\n{sender_name}" if tone in {"formal", "friendly"} else sender_name

    body = f"{greeting}\n\n{intro}\n\n{ask}\n\n{closing}"
    subject = ""
    if kind == "application_email":
        subject = f"Application: {role_title} — {sender_name}"
    elif kind == "follow_up":
        subject = f"Follow-up: {role_title} at {company}"
    elif kind == "thank_you":
        subject = f"Thank you — {role_title} conversation"

    return GeneratedOutreach(subject=subject, body=body)


async def generate_outreach_draft(
    *,
    kind: str,
    tone: str,
    variant: int,
    sender_name: str,
    sender_headline: str,
    sender_skills: list[str],
    recipient_name: str,
    company: str,
    role_title: str,
    job_summary: str = "",
) -> GeneratedOutreach:
    config = get_ai_config()
    if not config.enabled:
        return _deterministic_generate(
            kind=kind,
            tone=tone,
            variant=variant,
            sender_name=sender_name,
            sender_headline=sender_headline,
            sender_skills=sender_skills,
            recipient_name=recipient_name,
            company=company,
            role_title=role_title,
        )

    client = AsyncOpenAI(
        api_key=config.api_key,
        timeout=config.timeout_seconds,
        max_retries=config.max_retries,
    )
    prompt_user = (
        f"Kind: {kind}\nTone: {tone}\nChannel: {channel_for_kind(kind)}\n"
        f"Sender: {sender_name} ({sender_headline})\n"
        f"Verified skills: {', '.join(sender_skills[:8])}\n"
        f"Recipient: {recipient_name} at {company}\n"
        f"Role: {role_title}\n"
        + wrap_untrusted_block("job_context", job_summary)
    )
    try:
        completion = await client.beta.chat.completions.parse(
            model=config.model,
            messages=[
                {"role": "system", "content": OUTREACH_GENERATION_PROMPT.system_prompt},
                {"role": "user", "content": prompt_user},
            ],
            response_format=GeneratedOutreach,
        )
        parsed = completion.choices[0].message.parsed
        if parsed is None:
            raise ValueError("Empty AI response")
        if channel_for_kind(kind) == "linkedin":
            parsed.subject = ""
        return parsed
    except Exception:
        logger.exception("AI outreach generation failed; falling back to grounded template")
        return _deterministic_generate(
            kind=kind,
            tone=tone,
            variant=variant,
            sender_name=sender_name,
            sender_headline=sender_headline,
            sender_skills=sender_skills,
            recipient_name=recipient_name,
            company=company,
            role_title=role_title,
        )
