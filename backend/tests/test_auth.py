from httpx import AsyncClient
from sqlalchemy import select

from app.models.profile import CareerProfile
from app.services.auth_service import AuthService


async def test_register_login_and_me_flow(client: AsyncClient, db_session_factory) -> None:
    res = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": "Aria.Sen@example.com", "password": "Password123"},
    )
    assert res.status_code == 201
    data = res.json()
    assert data["user"]["email"] == "aria.sen@example.com"
    assert data["token_type"] == "bearer"
    access_token = data["access_token"]

    # Verify initial CareerProfile created
    async with db_session_factory() as session:
        profiles = (await session.execute(select(CareerProfile))).scalars().all()
        assert len(profiles) == 1
        assert profiles[0].first_name == "Aria"
        assert profiles[0].last_name == "Sen"

    # Duplicate email fails
    dup = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Two", "email": "aria.sen@example.com", "password": "Password123"},
    )
    assert dup.status_code == 409

    # Protected /me works with bearer token
    me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access_token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "aria.sen@example.com"

    # Protected /me rejects missing/invalid token
    unauth = await client.get("/api/v1/auth/me")
    assert unauth.status_code == 401
    bad_tok = await client.get("/api/v1/auth/me", headers={"Authorization": "Bearer invalid.jwt.token"})
    assert bad_tok.status_code == 401


async def test_weak_password_and_invalid_login_rejected(client: AsyncClient) -> None:
    weak = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": "weak@example.com", "password": "onlyletters"},
    )
    assert weak.status_code == 422

    await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": "valid@example.com", "password": "Password123"},
    )
    wrong = await client.post(
        "/api/v1/auth/login",
        json={"email": "valid@example.com", "password": "WrongPassword1"},
    )
    assert wrong.status_code == 401
    assert wrong.json()["error"]["code"] == "invalid_credentials"


async def test_refresh_rotation_and_logout_revocation(client: AsyncClient) -> None:
    reg = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": "rotate@example.com", "password": "Password123"},
    )
    tokens = reg.json()
    old_refresh = tokens["refresh_token"]

    refreshed = await client.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert refreshed.status_code == 200
    new_tokens = refreshed.json()
    assert new_tokens["refresh_token"] != old_refresh

    # Reusing old refresh token must fail
    reused = await client.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert reused.status_code == 401

    # Logout revokes current refresh token
    out = await client.post(
        "/api/v1/auth/logout",
        json={"refresh_token": new_tokens["refresh_token"]},
        headers={"Authorization": f"Bearer {new_tokens['access_token']}"},
    )
    assert out.status_code == 200

    after_logout = await client.post("/api/v1/auth/refresh", json={"refresh_token": new_tokens["refresh_token"]})
    assert after_logout.status_code == 401


async def test_password_reset_and_account_deletion(client: AsyncClient, db_session_factory) -> None:
    reg = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": "reset@example.com", "password": "Password123"},
    )
    refresh_token = reg.json()["refresh_token"]

    # Non-enumerating forgot-password endpoint
    forgot_unknown = await client.post("/api/v1/auth/forgot-password", json={"email": "nobody@example.com"})
    forgot_known = await client.post("/api/v1/auth/forgot-password", json={"email": "reset@example.com"})
    assert forgot_unknown.status_code == 200
    assert forgot_known.status_code == 200
    assert forgot_unknown.json() == forgot_known.json()

    # Issue token via service to test reset confirmation without exposing token over HTTP
    async with db_session_factory() as session:
        raw_reset_token = await AuthService(session).request_password_reset("reset@example.com")
    assert raw_reset_token is not None

    reset_res = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_reset_token, "new_password": "NewPassword456"},
    )
    assert reset_res.status_code == 200

    # Token cannot be reused
    reuse_res = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_reset_token, "new_password": "AnotherPassword789"},
    )
    assert reuse_res.status_code == 400

    # Prior refresh token was revoked on password reset
    stale_refresh = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert stale_refresh.status_code == 401

    # Login succeeds with new password
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "reset@example.com", "password": "NewPassword456"},
    )
    assert login_res.status_code == 200
    new_access = login_res.json()["access_token"]

    # Delete account
    del_res = await client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {new_access}"})
    assert del_res.status_code == 200

    me_after_del = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {new_access}"})
    assert me_after_del.status_code == 401
