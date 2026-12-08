from dataclasses import dataclass


@dataclass(frozen=True)
class PeopleProviderStatus:
    id: str
    name: str
    available: bool
    note: str


def list_people_providers() -> list[PeopleProviderStatus]:
    return [
        PeopleProviderStatus(
            id="manual_public",
            name="User-Submitted Public Contact",
            available=True,
            note="Stores public contacts and source attribution submitted by the user. No names or emails are invented.",
        ),
        PeopleProviderStatus(
            id="company_directory_api",
            name="Permitted Company Directory Integration",
            available=False,
            note="Requires an approved third-party provider key. Restricted LinkedIn scraping is never performed.",
        ),
    ]
