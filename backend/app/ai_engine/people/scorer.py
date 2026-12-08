CATEGORY_WEIGHTS: dict[str, int] = {
    "hiring_manager": 90,
    "recruiter": 85,
    "talent_acquisition": 82,
    "department_manager": 80,
    "referral": 78,
    "hr": 72,
    "employee": 65,
}


def score_contact_relevance(category: str, role: str, company: str, target_company: str | None = None) -> tuple[int, str]:
    base = CATEGORY_WEIGHTS.get(category, 65)
    note_parts = [f"Category baseline ({category.replace('_', ' ')}): {base}."]
    if target_company and company.strip().lower() == target_company.strip().lower():
        base = min(100, base + 8)
        note_parts.append(f"Matches target company {company}.")
    if any(k in role.lower() for k in ("engineering", "frontend", "backend", "technical", "talent")):
        base = min(100, base + 4)
        note_parts.append("Role title aligns with technical hiring.")
    return base, " ".join(note_parts)
