from dataclasses import dataclass


@dataclass(frozen=True)
class ProviderStatus:
    id: str
    name: str
    kind: str
    available: bool
    note: str


def list_job_providers() -> list[ProviderStatus]:
    return [
        ProviderStatus(
            id="manual",
            name="Manual Job Entry",
            kind="manual",
            available=True,
            note="Create and analyze job descriptions entered directly by the user.",
        ),
        ProviderStatus(
            id="public_url",
            name="Public Career Page URL",
            kind="url_ingestion",
            available=True,
            note="Fetches permitted public HTTP/HTTPS pages with SSRF protection. Restricted or login-gated sites are not bypassed.",
        ),
        ProviderStatus(
            id="greenhouse_api",
            name="Greenhouse Public Board Adapter",
            kind="official_api",
            available=False,
            note="Adapter ready; configure board tokens to enable external polling.",
        ),
    ]
