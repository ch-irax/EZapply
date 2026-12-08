# EZapply Frontend Integration Guide

This guide documents the complete EZapply REST API for frontend integration (Cursor / React + TypeScript).

- **Base URL (local dev)**: `http://localhost:8000/api/v1`
- **Interactive Swagger / OpenAPI**: `http://localhost:8000/docs` (`GET /openapi.json`)
- **Frontend Environment**: Set `VITE_API_BASE_URL=http://localhost:8000` and `VITE_USE_MOCK=false` when wiring the API client.

---

## Authentication & Request Conventions

- **Auth Header**: `Authorization: Bearer <access_token>` (required on all endpoints except `/health`, `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/forgot-password`, `/auth/reset-password`).
- **Token Lifecycle**:
  - Access tokens expire in `30` minutes (`expires_in: 1800`).
  - Refresh tokens rotate on every `POST /auth/refresh` call; reusing a rotated token returns `401`.
- **Standardized Error Format**:
  ```json
  {
    "error": {
      "code": "string_error_code",
      "message": "Human-readable error message",
      "details": []
    }
  }
  ```
  Common status codes: `400` (bad request / SSRF / invalid state transition), `401` (unauthorized), `404` (not found / not owned), `409` (duplicate resource / approval invalidated), `413` (payload > 10 MB or file > 5 MB), `422` (Pydantic validation error), `429` (rate limited).

---

## 1. Health

### `GET /api/v1/health`
- **Auth**: Public
- **Response (`200`)**:
  ```json
  { "status": "ok", "service": "ezapply-backend", "timestamp": "2026-12-08T16:30:00Z" }
  ```

---

## 2. Authentication (`/auth`)

### `POST /api/v1/auth/register`
- **Auth**: Public
- **Request**: `{ "name": "Aria Sen", "email": "aria@example.com", "password": "Password123" }` *(password ≥ 8 chars, at least 1 letter & 1 number)*
- **Response (`201`)**:
  ```json
  {
    "access_token": "<jwt>",
    "refresh_token": "<opaque>",
    "token_type": "bearer",
    "expires_in": 1800,
    "user": { "id": "uuid", "name": "Aria Sen", "email": "aria@example.com", "is_active": true, "created_at": "iso8601" }
  }
  ```
- **Errors**: `409 email_in_use`, `422 validation_error`

### `POST /api/v1/auth/login`
- **Auth**: Public
- **Request**: `{ "email": "aria@example.com", "password": "Password123" }`
- **Response (`200`)**: Same `AuthTokensResponse` as `/register`.
- **Errors**: `401 invalid_credentials`, `403 account_disabled`

### `POST /api/v1/auth/refresh`
- **Auth**: Public (uses refresh token)
- **Request**: `{ "refresh_token": "<opaque>" }`
- **Response (`200`)**: New `AuthTokensResponse` (previous refresh token is revoked).
- **Errors**: `401 invalid_refresh_token`

### `POST /api/v1/auth/logout`
- **Auth**: Bearer JWT
- **Request**: `{ "refresh_token": "<opaque>" }`
- **Response (`200`)**: `{ "message": "Signed out." }`

### `POST /api/v1/auth/forgot-password`
- **Auth**: Public
- **Request**: `{ "email": "aria@example.com" }`
- **Response (`200`)**: `{ "message": "If an account exists for that email, a password reset link has been issued." }`

### `POST /api/v1/auth/reset-password`
- **Auth**: Public
- **Request**: `{ "token": "<reset_token>", "new_password": "NewPassword456" }`
- **Response (`200`)**: `{ "message": "Password updated." }`
- **Errors**: `400 invalid_reset_token`

### `GET /api/v1/auth/me` & `DELETE /api/v1/auth/me`
- **Auth**: Bearer JWT
- `GET` → `200 UserResponse`
- `DELETE` → `200 { "message": "Account deleted." }` (deletes user, cascaded DB rows, and uploaded files)

---

## 3. Career Profile (`/profile`)

### `GET /api/v1/profile` & `GET /api/v1/profile/export`
- **Auth**: Bearer JWT
- **Response (`200`)**:
  ```json
  {
    "id": "uuid",
    "firstName": "Aria",
    "lastName": "Sen",
    "headline": "Frontend Engineer",
    "email": "aria@example.com",
    "phone": "",
    "location": "Bengaluru",
    "summary": "Building accessible React and Python applications.",
    "yearsOfExperience": 4,
    "skills": ["React", "TypeScript", "Python"],
    "education": [{ "id": "e1", "school": "RVCE", "credential": "B.Tech", "year": "2021" }],
    "experience": [{ "id": "x1", "company": "Northline", "title": "Engineer", "start": "2022", "end": "Present", "summary": "Built web apps." }],
    "projects": [{ "id": "uuid", "name": "EZapply", "summary": "Job search workspace.", "url": "https://example.com" }],
    "certifications": [{ "id": "uuid", "name": "AWS", "issuer": "Amazon", "year": "2024" }],
    "links": { "linkedin": "", "github": "", "portfolio": "" },
    "preferences": { "roles": ["Frontend Engineer"], "locations": ["Remote"], "employmentTypes": ["full-time"], "salaryNote": "" },
    "updatedAt": "iso8601"
  }
  ```

### `PUT /api/v1/profile`
- **Auth**: Bearer JWT
- **Request**: Same shape as `GET /profile` (without `id`/`updatedAt`; URLs in `links` and `projects[].url` must be `https://...` or `""`).
- **Response (`200`)**: Updated `CareerProfileResponse`.

---

## 4. Resumes (`/resumes`)

### `GET /api/v1/resumes`
- **Auth**: Bearer JWT
- **Response (`200`)**: `ResumeVersionResponse[]`

### `POST /api/v1/resumes`
- **Auth**: Bearer JWT
- **Request**: `multipart/form-data` with `file` (`.pdf` or `.docx`, max 5 MB, magic-byte verified).
- **Response (`201`)**:
  ```json
  {
    "id": "uuid",
    "fileName": "resume.docx",
    "format": "docx",
    "sizeBytes": 18240,
    "versionNumber": 1,
    "isConfirmed": false,
    "addedAt": "iso8601",
    "extraction": {
      "notice": "Extracted using deterministic parser. Review and confirm all fields before applying to your profile.",
      "skills": ["Python", "FastAPI"],
      "experience": [],
      "education": [],
      "projects": [],
      "certifications": [],
      "prompt_injection_flagged": false
    }
  }
  ```
- **Errors**: `400 unsupported_format | invalid_signature | empty_file`, `413 file_too_large`

### `POST /api/v1/resumes/{resume_id}/confirm`
- **Auth**: Bearer JWT
- **Request**: `{ "extraction": { ... }, "apply_to_profile": true }`
- **Response (`200`)**: `ResumeVersionResponse` (`isConfirmed: true`)

### `DELETE /api/v1/resumes/{resume_id}`
- **Auth**: Bearer JWT
- **Response (`200`)**: `{ "message": "Resume deleted." }`

---

## 5. Jobs & Matching (`/jobs`, `/matches`)

### `GET /api/v1/jobs/providers`
- **Auth**: Bearer JWT
- **Response (`200`)**: `[{ "id": "manual", "name": "...", "kind": "manual", "available": true, "note": "..." }, ...]`

### `GET /api/v1/jobs`
- **Auth**: Bearer JWT
- **Query Params**: `q`, `workplace` (`remote|hybrid|onsite|any`), `employment_type` (`full-time|part-time|contract|internship|any`), `location`, `saved_only` (`bool`), `sort` (`newest|title`), `limit` (`1..100`, default `20`), `offset` (`>=0`)
- **Response (`200`)**: `{ "items": JobResponse[], "total": 1, "limit": 20, "offset": 0 }`

### `POST /api/v1/jobs`
- **Auth**: Bearer JWT
- **Request**: `{ "title": "...", "company": "...", "companyAbout": "", "location": "Remote", "workplace": "remote", "employmentType": "full-time", "salary": null, "rawDescription": "...", "sourceUrl": null }`
- **Response (`201`)**: `JobResponse` (includes `analysis` with `requiredSkills`, `preferredSkills`, `tools`, `educationRequirements`, `traceableSpans`).
- **Errors**: `409 duplicate_job`

### `POST /api/v1/jobs/ingest-url`
- **Auth**: Bearer JWT
- **Request**: `{ "url": "https://company.com/careers/role", "title": null, "company": null, "location": null }`
- **Response (`201`)**: `JobResponse`
- **Errors**: `400 ssrf_blocked | dns_failed | response_too_large`, `409 duplicate_job`

### `GET /api/v1/jobs/{job_id}`, `PATCH /api/v1/jobs/{job_id}/save`, `DELETE /api/v1/jobs/{job_id}`
- **Auth**: Bearer JWT
- `PATCH /save` Request: `{ "saved": true }` → `200 JobResponse`

### `GET /api/v1/jobs/{job_id}/match` & `POST /api/v1/jobs/{job_id}/match`
- **Auth**: Bearer JWT
- `POST` Optional Request: `{ "technical": 0.35, "projects": 0.20, "experience": 0.20, "education": 0.10, "keyword": 0.15 }`
- **Response (`200`)**:
  ```json
  {
    "id": "uuid",
    "jobId": "uuid",
    "overall": 82,
    "technical": 75,
    "experience": 100,
    "projects": 80,
    "education": 90,
    "keyword": 70,
    "semanticSimilarity": null,
    "matchedSkills": ["Python", "FastAPI"],
    "missingSkills": ["Docker"],
    "unknownFields": [],
    "suggestions": ["Add Docker to a project or experience entry if you have worked with it."],
    "explanation": "Weighted score: ...",
    "weights": { "technical": 0.35, "projects": 0.2, "experience": 0.2, "education": 0.1, "keyword": 0.15 },
    "updatedAt": "iso8601"
  }
  ```

### `GET /api/v1/matches`
- **Auth**: Bearer JWT
- **Response (`200`)**: `MatchBreakdownResponse[]`

---

## 6. People Discovery (`/people`)

- `GET /api/v1/people/providers` (Auth) → `PeopleProviderResponse[]`
- `GET /api/v1/people` (Auth, query: `q`, `category`, `company`, `saved_only`, `limit`, `offset`) → `{ "items": PersonResponse[], "total": int, "limit": int, "offset": int }`
- `POST /api/v1/people` (Auth) — `{ "name", "role", "category", "company", "location?", "publicProfileUrl?", "publicContactInfo?", "providerName?", "sourceUrl?", "targetCompany?" }` → `201 PersonResponse`
- `GET /api/v1/people/{person_id}` (Auth) → `200 PersonResponse`
- `POST /api/v1/people/{person_id}/save` & `DELETE /api/v1/people/{person_id}/save` (Auth) → `200 PersonResponse`
- `DELETE /api/v1/people/{person_id}` (Auth) → `200 { "message": "Contact deleted." }`

---

## 7. Outreach Studio (`/outreach`)

- `GET /api/v1/outreach` (Auth) → `200 OutreachDraftResponse[]`
- `POST /api/v1/outreach/generate` (Auth) — `{ "kind": "connection|recruiter|hr|referral|application_email|follow_up|thank_you", "tone": "professional|friendly|concise|formal|confident|direct|warm", "contactId?": "uuid", "jobId?": "uuid", "variant?": 0, "customSubject?": "...", "customBody?": "..." }` → `201 OutreachDraftResponse`
- `GET /api/v1/outreach/{draft_id}` (Auth) → `200 OutreachDraftResponse` (includes `versions[]`)
- `PUT /api/v1/outreach/{draft_id}` (Auth) — `{ "subject": "...", "body": "...", "tone?": "..." }` → `200 OutreachDraftResponse` *(material edits invalidate prior `APPROVED` status)*
- `POST /api/v1/outreach/{draft_id}/regenerate` (Auth) — `{ "tone?": "...", "variant?": 1 }` → `200 OutreachDraftResponse`
- `DELETE /api/v1/outreach/{draft_id}` (Auth) → `200 { "message": "Outreach draft deleted." }`

---

## 8. Human-in-the-Loop Approvals (`/approvals`)

- `GET /api/v1/approvals` (Auth, query: `status`) → `200 ApprovalResponse[]`
- `POST /api/v1/approvals` (Auth) — `{ "draftId": "uuid", "expiresInHours": 72 }` → `201 ApprovalResponse` (`PENDING_APPROVAL`)
- `POST /api/v1/approvals/{approval_id}/approve` (Auth) → `200 ApprovalResponse` (`APPROVED`)
- `POST /api/v1/approvals/{approval_id}/reject` (Auth) → `200 ApprovalResponse` (`REJECTED`)
- `POST /api/v1/approvals/{approval_id}/prepare-action` (Auth) → `200 { "approvalId", "status": "USER_ACTION_REQUIRED", "channel", "subject", "body", "destinationUrl", "manualExecutionNotice" }`
  - Errors: `400 approval_required` (if not approved / rejected / expired), `409 approval_invalidated` (if draft changed after approval)
- `POST /api/v1/approvals/{approval_id}/complete` (Auth) → `200 ApprovalResponse` (`COMPLETED`)

---

## 9. Applications & Follow-Ups (`/applications`, `/follow-ups`)

- `GET /api/v1/applications` (Auth, query: `stage`) → `200 ApplicationResponse[]`
- `GET /api/v1/applications/{application_id}` (Auth) → `200 ApplicationResponse`
- `PATCH /api/v1/applications/{application_id}` (Auth) — `{ "stage?", "resumeId?", "interviewNotes?" }` → `200 ApplicationResponse`
- `GET /api/v1/follow-ups` (Auth, query: `status` = `upcoming|overdue|completed`) → `200 FollowUpResponse[]`
- `POST /api/v1/follow-ups` (Auth) — `{ "company", "contactName", "dueOn": "YYYY-MM-DD", "note?", "contactId?", "jobId?" }` → `201 FollowUpResponse`
- `PATCH /api/v1/follow-ups/{follow_up_id}` (Auth) — `{ "dueOn?", "note?", "completed?" }` → `200 FollowUpResponse`
- `POST /api/v1/follow-ups/{follow_up_id}/snooze` (Auth, query: `days` = `3`) → `200 FollowUpResponse`
- `DELETE /api/v1/follow-ups/{follow_up_id}` (Auth) → `200 { "message": "Follow-up deleted." }`

---

## 10. Analytics, Activity & Settings (`/analytics`, `/activity`, `/settings`)

- `GET /api/v1/analytics` (Auth) → `200 AnalyticsResponse`
- `GET /api/v1/activity` (Auth, query: `limit`) → `200 ActivityLogResponse[]`
- `GET /api/v1/settings` & `PUT /api/v1/settings` (Auth) → `200 UserSettingsResponse`
