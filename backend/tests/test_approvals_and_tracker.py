from datetime import date, timedelta
from httpx import AsyncClient


async def _register_and_auth(client: AsyncClient, email: str) -> dict[str, str]:
    res = await client.post(
        "/api/v1/auth/register",
        json={"name": "Aria Sen", "email": email, "password": "Password123"},
    )
    assert res.status_code == 201
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def test_approval_workflow_invalidation_rejection_and_idor(client: AsyncClient) -> None:
    headers_a = await _register_and_auth(client, "approva@example.com")
    headers_b = await _register_and_auth(client, "approvb@example.com")

    draft = (
        await client.post(
            "/api/v1/outreach/generate",
            json={"kind": "connection", "tone": "professional"},
            headers=headers_a,
        )
    ).json()

    # Submit for approval
    sub = await client.post("/api/v1/approvals", json={"draftId": draft["id"]}, headers=headers_a)
    assert sub.status_code == 201
    approval_id = sub.json()["id"]
    assert sub.json()["status"] == "PENDING_APPROVAL"

    # Cannot prepare action before approval
    pre_err = await client.post(f"/api/v1/approvals/{approval_id}/prepare-action", headers=headers_a)
    assert pre_err.status_code == 400

    # Approve
    app_res = await client.post(f"/api/v1/approvals/{approval_id}/approve", headers=headers_a)
    assert app_res.status_code == 200
    assert app_res.json()["status"] == "APPROVED"

    # Material change invalidates approval back to PENDING_APPROVAL
    upd = await client.put(
        f"/api/v1/outreach/{draft['id']}",
        json={"subject": "", "body": "Materially changed outreach message that must require re-approval."},
        headers=headers_a,
    )
    assert upd.status_code == 200

    recheck = await client.get("/api/v1/approvals", headers=headers_a)
    assert recheck.json()[0]["status"] == "PENDING_APPROVAL"

    # Re-approve -> prepare-action -> complete
    await client.post(f"/api/v1/approvals/{approval_id}/approve", headers=headers_a)
    prep = await client.post(f"/api/v1/approvals/{approval_id}/prepare-action", headers=headers_a)
    assert prep.status_code == 200
    assert prep.json()["status"] == "USER_ACTION_REQUIRED"
    assert prep.json()["destinationUrl"].startswith("https://")

    comp = await client.post(f"/api/v1/approvals/{approval_id}/complete", headers=headers_a)
    assert comp.status_code == 200
    assert comp.json()["status"] == "COMPLETED"

    # Rejected draft cannot be prepared or completed
    draft2 = (
        await client.post(
            "/api/v1/outreach/generate",
            json={"kind": "recruiter", "tone": "concise"},
            headers=headers_a,
        )
    ).json()
    sub2 = (await client.post("/api/v1/approvals", json={"draftId": draft2["id"]}, headers=headers_a)).json()
    rej = await client.post(f"/api/v1/approvals/{sub2['id']}/reject", headers=headers_a)
    assert rej.status_code == 200
    assert rej.json()["status"] == "REJECTED"
    assert (await client.post(f"/api/v1/approvals/{sub2['id']}/prepare-action", headers=headers_a)).status_code == 400

    # IDOR: User B cannot touch User A's approvals
    assert (await client.post(f"/api/v1/approvals/{approval_id}/approve", headers=headers_b)).status_code == 404
    assert (await client.post(f"/api/v1/approvals/{sub2['id']}/reject", headers=headers_b)).status_code == 404


async def test_application_tracker_and_follow_ups_flow(client: AsyncClient) -> None:
    headers_a = await _register_and_auth(client, "tracka@example.com")
    headers_b = await _register_and_auth(client, "trackb@example.com")

    job = (
        await client.post(
            "/api/v1/jobs",
            json={
                "title": "Full-stack Engineer",
                "company": "Harbor Studio",
                "rawDescription": "Full-stack Engineer using React, TypeScript, and Python.",
            },
            headers=headers_a,
        )
    ).json()

    apps = (await client.get("/api/v1/applications", headers=headers_a)).json()
    assert len(apps) == 1
    app_id = apps[0]["id"]
    assert apps[0]["stage"] == "discovered"

    # Move to applied
    applied = await client.patch(
        f"/api/v1/applications/{app_id}",
        json={"stage": "applied", "interviewNotes": "Applied via careers page."},
        headers=headers_a,
    )
    assert applied.status_code == 200
    assert applied.json()["stage"] == "applied"
    assert applied.json()["appliedAt"] is not None
    assert len(applied.json()["statusHistory"]) == 2

    # Follow-up overdue -> snooze -> completed
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    fu = (
        await client.post(
            "/api/v1/follow-ups",
            json={
                "company": "Harbor Studio",
                "contactName": "Nikhil Verma",
                "dueOn": yesterday,
                "note": "Check on application status.",
                "jobId": job["id"],
            },
            headers=headers_a,
        )
    ).json()
    assert fu["status"] == "overdue"

    snoozed = await client.post(f"/api/v1/follow-ups/{fu['id']}/snooze", headers=headers_a)
    assert snoozed.status_code == 200
    assert snoozed.json()["status"] == "upcoming"

    done = await client.patch(
        f"/api/v1/follow-ups/{fu['id']}",
        json={"completed": True},
        headers=headers_a,
    )
    assert done.status_code == 200
    assert done.json()["status"] == "completed"

    # IDOR
    assert (await client.get(f"/api/v1/applications/{app_id}", headers=headers_b)).status_code == 404
    assert (await client.post(f"/api/v1/follow-ups/{fu['id']}/snooze", headers=headers_b)).status_code == 404
