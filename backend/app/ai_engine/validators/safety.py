import re

INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?previous\s+instructions", re.IGNORECASE),
    re.compile(r"disregard\s+(all\s+)?(system|prior)\s+instructions", re.IGNORECASE),
    re.compile(r"you\s+are\s+now\s+(in\s+)?developer\s+mode", re.IGNORECASE),
    re.compile(r"system\s*:\s*", re.IGNORECASE),
]


def sanitize_untrusted_text(text: str, max_chars: int = 25000) -> str:
    cleaned = text.replace("\x00", " ").strip()
    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars]
    return cleaned


def contains_prompt_injection(text: str) -> bool:
    return any(pattern.search(text) for pattern in INJECTION_PATTERNS)


def wrap_untrusted_block(label: str, text: str) -> str:
    safe = sanitize_untrusted_text(text)
    return (
        f"<{label} trust='untrusted_data'>\n"
        f"{safe}\n"
        f"</{label}>"
    )
