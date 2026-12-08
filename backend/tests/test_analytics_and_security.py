from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from httpx import ASGITransport, AsyncClient
import httpx
import pytest

from app.core.config import get_settings
from app.core.exceptions import AppError
from app.database.session import get_db
from app.main import create_app
from app.models.workflow import Approval
from app.utils.ssrf import fetch_public_text, validate_public_url
from sqlalchemy import select


async def _register_and_auth(client: AsyncClient, email: str) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": email, "password": "Password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_analytics_empty_state_and_real_metrics(client: AsyncClient) -> None:
    headers = await _register_and_auth(client, "analytics@example.com")

    # Empty state: all zeros, no fabricated metrics
    empty = await client.get("/api/v1/analytics", headers=headers)
    assert empty.status_code == 200
    data = empty.json()
    assert data["jobsDiscovered"] == 0
    assert data["savedJobs"] == 0
    assert data["approvalRate"] == 0.0
    assert data["conversionRates"]["appliedToInterview"] == 0.0

    # Add job, save it, compute match, move app to interview_scheduled, create & approve draft
    job = (
        await client.post(
            "/api/v1/jobs",
            json={
                "title": "Python Engineer",
                "company": "Northline",
                "rawDescription": "Python and FastAPI engineer with 2+ years experience.",
            },
            headers=headers,
        )
    ).json()
    await client.patch(f"/api/v1/jobs/{job['id']}/save", json={"saved": True}, headers=headers)
    await client.post(f"/api/v1/jobs/{job['id']}/match", headers=headers)

    apps = (await client.get("/api/v1/applications", headers=headers)).json()
    await client.patch(
        f"/api/v1/applications/{apps[0]['id']}",
        json={"stage": "interview_scheduled"},
        headers=headers,
    )

    draft = (
        await client.post(
            "/api/v1/outreach/generate",
            json={"kind": "recruiter", "jobId": job["id"]},
            headers=headers,
        )
    ).json()
    sub = (await client.post("/api/v1/approvals", json={"draftId": draft["id"]}, headers=headers)).json()
    await client.post(f"/api/v1/approvals/{sub['id']}/approve", headers=headers)

    await client.post(
        "/api/v1/follow-ups",
        json={"company": "Northline", "contactName": "Rohan", "dueOn": date.today().isoformat()},
        headers=headers,
    )

    populated = (await client.get("/api/v1/analytics", headers=headers)).json()
    assert populated["jobsDiscovered"] == 1
    assert populated["savedJobs"] == 1
    assert populated["interviews"] == 1
    assert populated["outreachDrafts"] == 1
    assert populated["approvalRate"] == 100.0
    assert populated["followUps"]["upcoming"] == 1

    # Activity & settings
    activity = await client.get("/api/v1/activity", headers=headers)
    assert activity.status_code == 200
    assert len(activity.json()) >= 3

    settings_res = await client.put(
        "/api/v1/settings",
        json={
            "notifications": {"jobs": False, "followUps": True, "approvals": True, "productUpdates": False},
            "privacy": {"retainDraftsInSession": True, "shareUsagePreview": False},
        },
        headers=headers,
    )
    assert settings_res.status_code == 200
    assert settings_res.json()["notifications"]["jobs"] is False


async def test_sql_injection_payloads_safe_and_openapi_valid(client: AsyncClient) -> None:
    headers = await _register_and_auth(client, "sqli@example.com")
    for payload in ["' OR 1=1 --", "\"; DROP TABLE users; --", "' UNION SELECT * FROM users --"]:
        res_jobs = await client.get(f"/api/v1/jobs?q={payload}", headers=headers)
        res_people = await client.get(f"/api/v1/people?q={payload}", headers=headers)
        assert res_jobs.status_code == 200
        assert res_jobs.json()["items"] == []
        assert res_people.status_code == 200
        assert res_people.json()["items"] == []

    openapi = await client.get("/openapi.json")
    assert openapi.status_code == 200
    spec = openapi.json()
    spec_paths = spec["paths"]

    # Verify every implemented /api/v1 route appears in OpenAPI spec
    app = create_app()
    for route in app.routes:
        route_path = getattr(route, "path", "")
        if route_path.startswith("/api/v1"):
            assert route_path in spec_paths, f"Missing from OpenAPI: {route_path}"
            for method in getattr(route, "methods", set()) - {"HEAD", "OPTIONS"}:
                assert method.lower() in spec_paths[route_path]


async def test_ssrf_ipv4_mapped_credentials_and_redirect_blocking(monkeypatch: pytest.MonkeyPatch) -> None:
    with pytest.raises(AppError):
        validate_public_url("https://user:pass@example.com/")
    with pytest.raises(AppError):
        validate_public_url("http://[::ffff:127.0.0.1]/")

    class RedirectTransport(httpx.AsyncBaseTransport):
        async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
            return httpx.Response(302, headers={"Location": "http://127.0.0.1/secret"})

    original_client = httpx.AsyncClient

    def patched_client(*args, **kwargs):
        kwargs["transport"] = RedirectTransport()
        return original_client(*args, **kwargs)

    monkeypatch.setattr("app.utils.ssrf.httpx.AsyncClient", patched_client)
    monkeypatch.setattr("app.utils.ssrf.validate_public_url", lambda u: (_ for _ in ()).throw(AppError("blocked", 400, "ssrf_blocked")) if "127.0.0.1" in u else u)

    with pytest.raises(AppError) as exc:
        await fetch_public_text("https://public.example.com/jobs/1")
    assert exc.value.code == "ssrf_blocked"


async def test_expired_approval_blocked_and_cross_user_isolation(client: AsyncClient, db_session_factory) -> None:
    headers_a = await _register_and_auth(client, "expa@example.com")
    headers_b = await _register_and_auth(client, "expb@example.com")

    draft = (
        await client.post(
            "/api/v1/outreach/generate",
            json={"kind": "connection", "tone": "professional"},
            headers=headers_a,
        )
    ).json()
    sub = (await client.post("/api/v1/approvals", json={"draftId": draft["id"]}, headers=headers_a)).json()

    # Force expiration in DB
    async with db_session_factory() as session:
        approval = (await session.execute(select(Approval))).scalar_one()
        approval.expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
        await session.commit()

    exp_res = await client.post(f"/api/v1/approvals/{sub['id']}/approve", headers=headers_a)
    assert exp_res.status_code == 400

    # Cross-user isolation: User B's analytics and activity do not include User A's records
    analytics_b = (await client.get("/api/v1/analytics", headers=headers_b)).json()
    assert analytics_b["outreachDrafts"] == 0
    activity_b = (await client.get("/api/v1/activity", headers=headers_b)).json()
    assert all("outreach" not in item["eventType"] for item in activity_b)


async def test_account_deletion_removes_uploaded_files(client: AsyncClient) -> None:
    from docx import Document
    import io

    headers = await _register_and_auth(client, "cleanup@example.com")
    doc = Document()
    doc.add_paragraph("Python Engineer")
    buf = io.BytesIO()
    doc.save(buf)

    up = await client.post(
        "/api/v1/resumes",
        files={"file": ("cv.docx", buf.getvalue(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        headers=headers,
    )
    assert up.status_code == 201

    upload_root = Path(get_settings().upload_dir)
    assert any(upload_root.rglob("*.docx"))

    del_res = await client.delete("/api/v1/auth/me", headers=headers)
    assert del_res.status_code == 200
    assert not list(upload_root.rglob("*.docx"))


async def test_rate_limiting_and_payload_size_limit(db_session_factory, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("RATE_LIMIT_REQUESTS", "3")
    monkeypatch.setenv("RATE_LIMIT_WINDOW_SECONDS", "60")
    monkeypatch.setenv("MAX_REQUEST_BODY_BYTES", "128")
    get_settings.cache_clear()
    try:
        app = create_app()

        async def override_get_db():
            async with db_session_factory() as session:
                yield session

        app.dependency_overrides[get_db] = override_get_db
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            # Oversized payload rejected with 413
            big = await c.post("/api/v1/auth/login", content=b"x" * 200, headers={"Content-Type": "application/json"})
            assert big.status_code == 413

            # Rate limit kicks in after 3 requests to same path
            for _ in range(3):
                r = await c.post("/api/v1/auth/forgot-password", json={"email": "a@example.com"})
                assert r.status_code == 200
            limited = await c.post("/api/v1/auth/forgot-password", json={"email": "a@example.com"})
            assert limited.status_code == 429
    finally:
        get_settings.cache_clear()
