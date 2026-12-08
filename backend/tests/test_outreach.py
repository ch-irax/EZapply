from httpx import AsyncClient


async def _register_and_auth(client: AsyncClient, email: str) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": email, "password": "Password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_outreach_generation_versioning_regeneration_and_idor(client: AsyncClient) -> None:
    headers_a = await _register_and_auth(client, "outreacha@example.com")
    headers_b = await _register_and_auth(client, "outreachb@example.com")

    person = (
        await client.post(
            "/api/v1/people",
            json={
                "name": "Rohan Iyer",
                "role": "Recruiter",
                "category": "recruiter",
                "company": "Northline",
            },
            headers=headers_a,
        )
    ).json()

    job = (
        await client.post(
            "/api/v1/jobs",
            json={
                "title": "Frontend Engineer",
                "company": "Northline",
                "rawDescription": "Frontend Engineer building React and TypeScript interfaces.",
            },
            headers=headers_a,
        )
    ).json()

    # Generate application_email (email channel)
    gen = await client.post(
        "/api/v1/outreach/generate",
        json={
            "kind": "application_email",
            "tone": "professional",
            "contactId": person["id"],
            "jobId": job["id"],
        },
        headers=headers_a,
    )
    assert gen.status_code == 201
    draft = gen.json()
    assert draft["channel"] == "email"
    assert "Frontend Engineer" in draft["subject"]
    assert "Rohan" in draft["body"]
    assert draft["currentVersion"] == 1
    assert len(draft["versions"]) == 1

    # Update draft -> v2
    upd = await client.put(
        f"/api/v1/outreach/{draft['id']}",
        json={"subject": "Updated subject", "body": "Hello Rohan, here is my updated application note for Northline."},
        headers=headers_a,
    )
    assert upd.status_code == 200
    assert upd.json()["currentVersion"] == 2
    assert len(upd.json()["versions"]) == 2

    # Regenerate -> v3
    regen = await client.post(
        f"/api/v1/outreach/{draft['id']}/regenerate",
        json={"tone": "concise"},
        headers=headers_a,
    )
    assert regen.status_code == 200
    assert regen.json()["currentVersion"] == 3
    assert len(regen.json()["versions"]) == 3

    # IDOR: User B cannot use User A's contactId/jobId or access User A's draft
    idor_gen = await client.post(
        "/api/v1/outreach/generate",
        json={"kind": "recruiter", "contactId": person["id"]},
        headers=headers_b,
    )
    assert idor_gen.status_code == 404
    assert (await client.get(f"/api/v1/outreach/{draft['id']}", headers=headers_b)).status_code == 404
    assert (
        await client.put(
            f"/api/v1/outreach/{draft['id']}",
            json={"subject": "Hack", "body": "Trying to overwrite another user draft here."},
            headers=headers_b,
        )
    ).status_code == 404
