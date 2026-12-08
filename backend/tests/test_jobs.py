from httpx import AsyncClient
import pytest


async def _register_and_auth(client: AsyncClient, email: str) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": email, "password": "Password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_job_providers_manual_creation_analysis_filters_and_idor(client: AsyncClient) -> None:
    headers_a = await _register_and_auth(client, "jobusera@example.com")
    headers_b = await _register_and_auth(client, "jobuserb@example.com")

    providers = await client.get("/api/v1/jobs/providers", headers=headers_a)
    assert providers.status_code == 200
    assert any(p["id"] == "manual" and p["available"] is True for p in providers.json())

    jd_text = (
        "Senior Frontend Engineer\n"
        "Requires 4+ years of experience with React, TypeScript, and CSS.\n"
        "B.Tech in Computer Science preferred.\n"
        "- Build accessible UI components.\n"
        "- Collaborate with backend engineers on FastAPI APIs.\n"
        "Salary: $120,000 - $140,000"
    )
    created = await client.post(
        "/api/v1/jobs",
        json={
            "title": "Senior Frontend Engineer",
            "company": "Northline",
            "location": "Bengaluru",
            "workplace": "hybrid",
            "employmentType": "full-time",
            "rawDescription": jd_text,
        },
        headers=headers_a,
    )
    assert created.status_code == 201
    job = created.json()
    assert job["yearsRequired"] == 4
    assert "React" in job["skills"]
    assert "TypeScript" in job["skills"]
    assert job["analysis"] is not None
    assert len(job["analysis"]["traceableSpans"]["skills"]) >= 1

    # Duplicate rejected
    dup = await client.post(
        "/api/v1/jobs",
        json={
            "title": "Senior Frontend Engineer",
            "company": "Northline",
            "location": "Bengaluru",
            "workplace": "hybrid",
            "employmentType": "full-time",
            "rawDescription": jd_text,
        },
        headers=headers_a,
    )
    assert dup.status_code == 409

    # Save job and filter
    saved = await client.patch(f"/api/v1/jobs/{job['id']}/save", json={"saved": True}, headers=headers_a)
    assert saved.status_code == 200
    assert saved.json()["saved"] is True

    listing = await client.get("/api/v1/jobs?q=Northline&saved_only=true&limit=10&offset=0", headers=headers_a)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1

    # IDOR: User B cannot access, save, or delete User A's job
    assert (await client.get(f"/api/v1/jobs/{job['id']}", headers=headers_b)).status_code == 404
    assert (await client.patch(f"/api/v1/jobs/{job['id']}/save", json={"saved": False}, headers=headers_b)).status_code == 404
    assert (await client.delete(f"/api/v1/jobs/{job['id']}", headers=headers_b)).status_code == 404


@pytest.mark.parametrize(
    "blocked_url",
    [
        "http://localhost:8000/secret",
        "http://127.0.0.1/admin",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.1/internal",
        "http://[::1]/",
        "http://example.com:22/",
        "file:///etc/passwd",
        "http://metadata.google.internal/computeMetadata/v1/",
    ],
)
async def test_ssrf_protection_blocks_restricted_urls(client: AsyncClient, blocked_url: str) -> None:
    headers = await _register_and_auth(client, f"ssrf_{hash(blocked_url)}@example.com")
    res = await client.post("/api/v1/jobs/ingest-url", json={"url": blocked_url}, headers=headers)
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "ssrf_blocked"
