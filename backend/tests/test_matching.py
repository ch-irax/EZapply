from httpx import AsyncClient


async def _register_and_auth(client: AsyncClient, email: str) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": email, "password": "Password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_matching_unknown_vs_missing_custom_weights_and_idor(client: AsyncClient) -> None:
    headers_a = await _register_and_auth(client, "matcha@example.com")
    headers_b = await _register_and_auth(client, "matchb@example.com")

    job_res = await client.post(
        "/api/v1/jobs",
        json={
            "title": "Backend Python Engineer",
            "company": "Northline",
            "location": "Remote",
            "workplace": "remote",
            "employmentType": "full-time",
            "rawDescription": (
                "Backend Python Engineer with 3+ years of experience in Python, FastAPI, PostgreSQL, and Docker. "
                "Bachelor degree in Computer Science."
            ),
        },
        headers=headers_a,
    )
    assert job_res.status_code == 201
    job_id = job_res.json()["id"]

    # 1. Empty profile -> unknownFields flagged, missingSkills empty
    empty_match = await client.get(f"/api/v1/jobs/{job_id}/match", headers=headers_a)
    assert empty_match.status_code == 200
    assert set(empty_match.json()["unknownFields"]) == {"skills", "projects", "education"}
    assert empty_match.json()["missingSkills"] == []

    # 2. Populate profile and recompute
    await client.put(
        "/api/v1/profile",
        json={
            "firstName": "Aria",
            "lastName": "Sen",
            "headline": "Python & FastAPI Engineer",
            "email": "matcha@example.com",
            "phone": "",
            "location": "Bengaluru",
            "summary": "Building scalable FastAPI and PostgreSQL backend services in Python.",
            "yearsOfExperience": 4,
            "skills": ["Python", "FastAPI", "PostgreSQL"],
            "education": [{"id": "e1", "school": "RVCE", "credential": "B.Tech Computer Science", "year": "2021"}],
            "experience": [
                {
                    "id": "x1",
                    "company": "Harbor",
                    "title": "Backend Engineer",
                    "start": "2022",
                    "end": "Present",
                    "summary": "Built Python FastAPI microservices and PostgreSQL pipelines.",
                }
            ],
            "projects": [{"id": "p1", "name": "API Core", "summary": "FastAPI and PostgreSQL service.", "url": ""}],
            "certifications": [],
            "links": {"linkedin": "", "github": "", "portfolio": ""},
            "preferences": {
                "roles": ["Backend Engineer"],
                "locations": ["Remote"],
                "employmentTypes": ["full-time"],
                "salaryNote": "",
            },
        },
        headers=headers_a,
    )

    recomputed = await client.post(
        f"/api/v1/jobs/{job_id}/match",
        json={"technical": 0.5, "projects": 0.2, "experience": 0.15, "education": 0.05, "keyword": 0.1},
        headers=headers_a,
    )
    assert recomputed.status_code == 200
    body = recomputed.json()
    assert "Python" in body["matchedSkills"]
    assert "Docker" in body["missingSkills"]
    assert body["unknownFields"] == []
    assert body["overall"] >= 70
    assert body["weights"]["technical"] == 0.5

    # 3. List matches
    listed = await client.get("/api/v1/matches", headers=headers_a)
    assert listed.status_code == 200
    assert len(listed.json()) == 1

    # 4. IDOR: User B cannot access User A's job match
    assert (await client.get(f"/api/v1/jobs/{job_id}/match", headers=headers_b)).status_code == 404
    assert (await client.post(f"/api/v1/jobs/{job_id}/match", headers=headers_b)).status_code == 404
