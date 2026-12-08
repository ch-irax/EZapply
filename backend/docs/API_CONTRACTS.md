# EZapply Backend API Contracts

Base URL (local development): `http://localhost:8000/api/v1`  
Interactive OpenAPI Docs: `http://localhost:8000/docs` (`GET /openapi.json`)

## Authentication & Security Conventions

- **Header**: `Authorization: Bearer <access_token>` (required for all non-auth endpoints).
- **Identity**: Derived strictly from the verified JWT. Never pass `user_id` in requests.
- **Error Format**:
  ```json
  {
    "error": {
      "code": "string_error_code",
      "message": "Human-readable summary",
      "details": []
    }
  }
  ```

---

## 1. Health
- `GET /health` — Public health check (`200 { status, service, timestamp }`).

## 2. Authentication (`/auth`)
- `POST /auth/register` — `{ name, email, password }` → `201 AuthTokensResponse`
- `POST /auth/login` — `{ email, password }` → `200 AuthTokensResponse`
- `POST /auth/refresh` — `{ refresh_token }` → `200 AuthTokensResponse` (rotates refresh token)
- `POST /auth/logout` (Auth) — `{ refresh_token }` → `200 { message }`
- `POST /auth/forgot-password` — `{ email }` → `200 { message }` (non-enumerating)
- `POST /auth/reset-password` — `{ token, new_password }` → `200 { message }`
- `GET /auth/me` (Auth) → `200 UserResponse`
- `DELETE /auth/me` (Auth) → `200 { message }` (cascades all user data)

## 3. Career Profile (`/profile`)
- `GET /profile` (Auth) → `200 CareerProfileResponse`
- `PUT /profile` (Auth) — `CareerProfilePayload` → `200 CareerProfileResponse`
- `GET /profile/export` (Auth) → `200 CareerProfileResponse`

## 4. Resumes (`/resumes`)
- `GET /resumes` (Auth) → `200 list[ResumeVersionResponse]`
- `POST /resumes` (Auth, `multipart/form-data` `file` PDF/DOCX ≤ 5 MB) → `201 ResumeVersionResponse` (`isConfirmed: false`)
- `POST /resumes/{resume_id}/confirm` (Auth) — `{ extraction, apply_to_profile }` → `200 ResumeVersionResponse`
- `DELETE /resumes/{resume_id}` (Auth) → `200 { message }`

## 5. Jobs & Matching (`/jobs`, `/matches`)
- `GET /jobs/providers` (Auth) → `200 list[JobProviderResponse]`
- `GET /jobs` (Auth, query: `q`, `workplace`, `employment_type`, `location`, `saved_only`, `sort`, `limit`, `offset`) → `200 { items, total, limit, offset }`
- `POST /jobs` (Auth) — `CreateManualJobRequest` → `201 JobResponse`
- `POST /jobs/ingest-url` (Auth) — `{ url, title?, company?, location? }` (SSRF-protected) → `201 JobResponse`
- `GET /jobs/{job_id}` (Auth) → `200 JobResponse`
- `PATCH /jobs/{job_id}/save` (Auth) — `{ saved }` → `200 JobResponse`
- `DELETE /jobs/{job_id}` (Auth) → `200 { message }`
- `GET /jobs/{job_id}/match` (Auth) → `200 MatchBreakdownResponse`
- `POST /jobs/{job_id}/match` (Auth) — optional `MatchWeightsRequest` → `200 MatchBreakdownResponse`
- `GET /matches` (Auth) → `200 list[MatchBreakdownResponse]`

## 6. People Discovery (`/people`)
- `GET /people/providers` (Auth) → `200 list[PeopleProviderResponse]`
- `GET /people` (Auth, query: `q`, `category`, `company`, `saved_only`, `limit`, `offset`) → `200 { items, total, limit, offset }`
- `POST /people` (Auth) — `CreateContactRequest` → `201 PersonResponse`
- `GET /people/{person_id}` (Auth) → `200 PersonResponse`
- `POST /people/{person_id}/save` (Auth) → `200 PersonResponse`
- `DELETE /people/{person_id}/save` (Auth) → `200 PersonResponse`
- `DELETE /people/{person_id}` (Auth) → `200 { message }`

## 7. Outreach Studio (`/outreach`)
- `GET /outreach` (Auth) → `200 list[OutreachDraftResponse]`
- `POST /outreach/generate` (Auth) — `GenerateOutreachRequest` → `201 OutreachDraftResponse`
- `GET /outreach/{draft_id}` (Auth) → `200 OutreachDraftResponse`
- `PUT /outreach/{draft_id}` (Auth) — `{ subject, body, tone? }` → `200 OutreachDraftResponse` (invalidates prior approval on material change)
- `POST /outreach/{draft_id}/regenerate` (Auth) — `{ tone?, variant? }` → `200 OutreachDraftResponse`

## 8. Human-in-the-Loop Approvals (`/approvals`)
- `GET /approvals` (Auth, query: `status`) → `200 list[ApprovalResponse]`
- `POST /approvals` (Auth) — `{ draftId, expiresInHours? }` → `201 ApprovalResponse` (`PENDING_APPROVAL`)
- `POST /approvals/{approval_id}/approve` (Auth) → `200 ApprovalResponse` (`APPROVED`)
- `POST /approvals/{approval_id}/reject` (Auth) → `200 ApprovalResponse` (`REJECTED`)
- `POST /approvals/{approval_id}/prepare-action` (Auth) → `200 PrepareActionResponse` (`USER_ACTION_REQUIRED`, returns `subject`, `body`, `destinationUrl` for manual execution)
- `POST /approvals/{approval_id}/complete` (Auth) → `200 ApprovalResponse` (`COMPLETED`)

## 9. Applications & Follow-Ups (`/applications`, `/follow-ups`)
- `GET /applications` (Auth, query: `stage`) → `200 list[ApplicationResponse]`
- `GET /applications/{application_id}` (Auth) → `200 ApplicationResponse`
- `PATCH /applications/{application_id}` (Auth) — `{ stage?, resumeId?, interviewNotes? }` → `200 ApplicationResponse`
- `GET /follow-ups` (Auth, query: `status` = `upcoming|overdue|completed`) → `200 list[FollowUpResponse]`
- `POST /follow-ups` (Auth) — `{ company, contactName, dueOn, note?, contactId?, jobId? }` → `201 FollowUpResponse`
- `PATCH /follow-ups/{follow_up_id}` (Auth) — `{ dueOn?, note?, completed? }` → `200 FollowUpResponse`
- `POST /follow-ups/{follow_up_id}/snooze` (Auth, query: `days`) → `200 FollowUpResponse`
- `DELETE /follow-ups/{follow_up_id}` (Auth) → `200 { message }`

## 10. Analytics, Activity & Settings (`/analytics`, `/activity`, `/settings`)
- `GET /analytics` (Auth) → `200 AnalyticsResponse`
- `GET /activity` (Auth, query: `limit`) → `200 list[ActivityLogResponse]`
- `GET /settings` (Auth) → `200 UserSettingsResponse`
- `PUT /settings` (Auth) — `UserSettingsResponse` → `200 UserSettingsResponse`
