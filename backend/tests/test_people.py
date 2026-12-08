from httpx import AsyncClient


async def _register_and_auth(client: AsyncClient, email: str) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": email, "password": "Password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_people_providers_creation_filtering_save_and_idor(client: AsyncClient) -> None:
    headers_a = await _register_and_auth(client, "peoplea@example.com")
    headers_b = await _register_and_auth(client, "peopleb@example.com")

    providers = await client.get("/api/v1/people/providers", headers=headers_a)
    assert providers.status_code == 200
    assert any(p["id"] == "manual_public" and p["available"] is True for p in providers.json())

    # SSRF URL on publicProfileUrl is blocked
    bad_url = await client.post(
        "/api/v1/people",
        json={
            "name": "Rohan Iyer",
            "role": "Engineering Manager",
            "category": "hiring_manager",
            "company": "Northline",
            "publicProfileUrl": "http://127.0.0.1/profile",
        },
        headers=headers_a,
    )
    assert bad_url.status_code == 400

    created = await client.post(
        "/api/v1/people",
        json={
            "name": "Rohan Iyer",
            "role": "Engineering Manager",
            "category": "hiring_manager",
            "company": "Northline",
            "location": "Bengaluru",
            "targetCompany": "Northline",
        },
        headers=headers_a,
    )
    assert created.status_code == 201
    person = created.json()
    assert person["relevance"] >= 90
    assert person["sources"][0]["providerName"] == "manual_public"
    assert person["saved"] is False

    # Save & filter
    saved = await client.post(f"/api/v1/people/{person['id']}/save", headers=headers_a)
    assert saved.status_code == 200
    assert saved.json()["saved"] is True

    listed = await client.get("/api/v1/people?category=hiring_manager&saved_only=true", headers=headers_a)
    assert listed.status_code == 200
    assert listed.json()["total"] == 1

    unsaved = await client.delete(f"/api/v1/people/{person['id']}/save", headers=headers_a)
    assert unsaved.status_code == 200
    assert unsaved.json()["saved"] is False

    # IDOR: User B cannot read, save, or delete User A's contact
    assert (await client.get(f"/api/v1/people/{person['id']}", headers=headers_b)).status_code == 404
    assert (await client.post(f"/api/v1/people/{person['id']}/save", headers=headers_b)).status_code == 404
    assert (await client.delete(f"/api/v1/people/{person['id']}", headers=headers_b)).status_code == 404
