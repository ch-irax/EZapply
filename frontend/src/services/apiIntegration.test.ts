import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { onAuthExpired, readStoredAuth, writeStoredAuth } from "@/lib/api"
import {
  activityService,
  analyticsService,
  approvalService,
  authService,
  followUpService,
  jobService,
  outreachService,
  peopleService,
  profileService,
  resumeService,
  settingsService,
} from "@/services"

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

describe("backend API integration", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_USE_MOCK", "false")
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:8000")
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it("authenticates, refreshes expired access tokens once, and clears session when refresh fails", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          access_token: "access-1",
          refresh_token: "refresh-1",
          expires_in: 1800,
          user: { id: "u1", name: "Aria Sen", email: "aria@example.com" },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ error: { code: "unauthorized", message: "Expired" } }, 401))
      .mockResolvedValueOnce(
        jsonResponse({
          access_token: "access-2",
          refresh_token: "refresh-2",
          expires_in: 1800,
          user: { id: "u1", name: "Aria Sen", email: "aria@example.com" },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          notifications: { jobs: true, followUps: true, approvals: true, productUpdates: false },
          privacy: { retainDraftsInSession: true, shareUsagePreview: false },
        }),
      )

    const user = await authService.login("aria@example.com", "Password123")
    writeStoredAuth({
      name: user.name,
      email: user.email,
      accessToken: user.accessToken,
      refreshToken: user.refreshToken,
    })

    const settings = await settingsService.get()
    expect(settings.notifications.jobs).toBe(true)
    expect(readStoredAuth()?.accessToken).toBe("access-2")

    // When refresh fails, auth-expired fires and session is cleared
    const expiredListener = vi.fn()
    const unsub = onAuthExpired(expiredListener)
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: { code: "unauthorized", message: "Expired" } }, 401))
      .mockResolvedValueOnce(jsonResponse({ error: { code: "invalid_refresh_token", message: "Revoked" } }, 401))

    await expect(settingsService.get()).rejects.toThrow("Expired")
    expect(expiredListener).toHaveBeenCalledTimes(1)
    expect(readStoredAuth()).toBeNull()
    unsub()
  })

  it("maps and validates profile, resumes, jobs, matching, people, outreach, approvals, follow-ups, analytics, and activity", async () => {
    writeStoredAuth({
      name: "Aria Sen",
      email: "aria@example.com",
      accessToken: "token-ok",
      refreshToken: "refresh-ok",
    })

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith("/profile")) {
        return jsonResponse({
          id: "p1",
          firstName: "Aria",
          lastName: "Sen",
          headline: "Engineer",
          email: "aria@example.com",
          phone: "",
          location: "Bengaluru",
          summary: "Building accessible React and Python applications.",
          yearsOfExperience: 4,
          skills: ["React", "Python"],
          education: [{ id: "e1", school: "RVCE", credential: "B.Tech", year: "2021" }],
          experience: [{ id: "x1", company: "Northline", title: "Engineer", start: "2022", end: "Present", summary: "Shipped UI." }],
          projects: [],
          certifications: [],
          links: { linkedin: "", github: "", portfolio: "" },
          preferences: { roles: ["Frontend"], locations: ["Remote"], employmentTypes: ["full-time"], salaryNote: "" },
        })
      }
      if (url.endsWith("/resumes")) {
        return jsonResponse([
          {
            id: "r1",
            fileName: "aria.pdf",
            format: "pdf",
            sizeBytes: 2048,
            versionNumber: 1,
            isConfirmed: false,
            addedAt: "2026-12-08T10:00:00Z",
            extraction: { notice: "Review", skills: ["React"], experience: [], education: [], projects: [] },
          },
        ])
      }
      if (url.includes("/jobs?limit=100")) {
        return jsonResponse({
          items: [
            {
              id: "j1",
              title: "Frontend Engineer",
              company: "Northline",
              companyAbout: "Transit",
              location: "Remote",
              workplace: "remote",
              employmentType: "full-time",
              experienceLabel: "3+ years",
              yearsRequired: 3,
              salary: null,
              postedAt: "2026-12-01T00:00:00Z",
              summary: "Build UI",
              responsibilities: ["Ship"],
              skills: ["React"],
              saved: true,
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        })
      }
      if (url.endsWith("/matches")) {
        return jsonResponse([
          {
            id: "m1",
            jobId: "j1",
            overall: 88,
            technical: 100,
            experience: 100,
            projects: 60,
            education: 90,
            matchedSkills: ["React"],
            missingSkills: [],
            suggestions: ["Great fit"],
            explanation: "Weighted score",
          },
        ])
      }
      if (url.endsWith("/applications")) {
        return jsonResponse([{ id: "a1", jobId: "j1", stage: "applied" }])
      }
      if (url.includes("/people?limit=100")) {
        return jsonResponse({
          items: [
            {
              id: "c1",
              name: "Rohan Iyer",
              role: "Recruiter",
              category: "recruiter",
              company: "Northline",
              location: "Bengaluru",
              relevance: 85,
              relevanceNote: "Aligned",
              sources: [{ providerName: "manual_public", sourceUrl: null, verifiedAt: null }],
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        })
      }
      if (url.endsWith("/outreach")) {
        return jsonResponse([
          {
            id: "d1",
            kind: "connection",
            tone: "professional",
            channel: "linkedin",
            contactId: "c1",
            jobId: "j1",
            subject: "",
            body: "Hello Rohan, great to connect regarding Northline.",
            currentVersion: 1,
            createdAt: "2026-12-08T10:00:00Z",
          },
        ])
      }
      if (url.endsWith("/approvals")) {
        return jsonResponse([
          {
            id: "ap1",
            draftId: "d1",
            contactId: "c1",
            actionType: "connection",
            channel: "linkedin",
            status: "PENDING_APPROVAL",
            subject: "",
            body: "Hello Rohan, great to connect regarding Northline.",
            personName: "Rohan Iyer",
            company: "Northline",
            roleTitle: "Frontend Engineer",
            destinationUrl: null,
            createdAt: "2026-12-08T10:00:00Z",
          },
        ])
      }
      if (url.endsWith("/follow-ups")) {
        return jsonResponse([
          {
            id: "f1",
            company: "Northline",
            contactName: "Rohan Iyer",
            contactId: "c1",
            jobId: "j1",
            dueOn: "2026-12-10",
            note: "Check in",
            suggestedMessage: "Hello Rohan...",
            completed: false,
            status: "upcoming",
          },
        ])
      }
      if (url.endsWith("/analytics")) {
        return jsonResponse({
          savedJobs: 1,
          outreachDrafts: 1,
          approvalRate: 0,
          byStage: [{ stage: "applied", label: "Applied", count: 1 }],
          followUps: { upcoming: 1, overdue: 0, completed: 0 },
          matchBands: [{ band: "80-100", count: 1 }],
        })
      }
      if (url.endsWith("/activity")) {
        return jsonResponse([
          { id: "act1", eventType: "job.save", summary: "Saved Frontend Engineer", createdAt: "2026-12-08T10:00:00Z" },
        ])
      }
      return jsonResponse({ error: { code: "not_found", message: "Unhandled" } }, 404)
    })

    const profile = await profileService.get()
    expect(profile.firstName).toBe("Aria")

    const resumes = await resumeService.list()
    expect(resumes[0].origin).toBe("backend")
    expect(resumes[0].isConfirmed).toBe(false)

    const jobs = await jobService.list()
    expect(jobs[0].stage).toBe("applied")
    expect(jobs[0].match.overall).toBe(88)

    const people = await peopleService.list()
    expect(people[0].fictional).toBe(false)

    const drafts = await outreachService.list()
    expect(drafts[0].personId).toBe("c1")

    const approvals = await approvalService.list()
    expect(approvals[0].status).toBe("pending")

    const followUps = await followUpService.list()
    expect(followUps[0].status).toBe("upcoming")

    const analytics = await analyticsService.get()
    expect(analytics.saved).toBe(1)

    const activity = await activityService.list()
    expect(activity[0].text).toBe("Saved Frontend Engineer")

    expect(fetchMock).toHaveBeenCalled()
  })
})
