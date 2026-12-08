import { z } from "zod"
import { buildMatch } from "@/lib/matching"
import { followUpStatus } from "@/lib/date"
import { channelFor } from "@/lib/outreach"
import { formatBytes } from "@/lib/utils"
import { STAGES } from "@/constants/labels"
import { apiRequest, readStoredAuth, usesMockData } from "@/lib/api"
import type {
  ActivityItem,
  AnalyticsSnapshot,
  ApprovalStatus,
  ApprovalView,
  Job,
  JobWithMatch,
  MatchBreakdown,
  OutreachDraft,
  Person,
  PersonCategory,
  ResumeExtraction,
  ResumeVersion,
  SessionUser,
  Tone,
  UserProfile,
  UserSettings,
} from "@/types/domain"
import * as db from "@/mocks/db"
import { wait } from "@/services/runtime"
import {
  activityLogResponseSchema,
  analyticsResponseSchema,
  applicationResponseSchema,
  approvalResponseSchema,
  authTokensSchema,
  followUpResponseSchema,
  jobListResponseSchema,
  jobResponseSchema,
  matchResponseSchema,
  messageResponseSchema,
  outreachDraftResponseSchema,
  peopleListResponseSchema,
  personResponseSchema,
  prepareActionResponseSchema,
  profileResponseSchema,
  resumeResponseSchema,
  userSettingsSchema,
} from "@/services/apiSchemas"

const illustrative = {
  note: "These three charts are invented numbers for the preview. They are not measurements from a mailbox or a job board.",
  discovery: [
    { month: "Jul", jobs: 4 },
    { month: "Aug", jobs: 6 },
    { month: "Sep", jobs: 5 },
    { month: "Oct", jobs: 8 },
    { month: "Nov", jobs: 7 },
    { month: "Dec", jobs: 6 },
  ],
  responseRate: [
    { month: "Jul", rate: 18 },
    { month: "Aug", rate: 22 },
    { month: "Sep", rate: 16 },
    { month: "Oct", rate: 25 },
    { month: "Nov", rate: 21 },
    { month: "Dec", rate: 19 },
  ],
  outreach: [
    { week: "W1", drafts: 3, approved: 1 },
    { week: "W2", drafts: 4, approved: 2 },
    { week: "W3", drafts: 2, approved: 2 },
    { week: "W4", drafts: 5, approved: 3 },
  ],
}

function withMatch(): JobWithMatch[] {
  const snap = db.workspaceSnapshot()
  return snap.jobs.map((job) => ({ ...job, match: buildMatch(snap.profile, job) }))
}

function approvalViews(): ApprovalView[] {
  const snap = db.workspaceSnapshot()
  return snap.approvals.map((approval) => {
    const message = snap.messages.find((item) => item.id === approval.messageId)
    if (!message) throw new Error("A draft is missing its message.")
    const person = snap.people.find((item) => item.id === message.personId)
    const job = snap.jobs.find((item) => item.id === message.jobId)
    return {
      ...approval,
      message,
      personName: person?.name ?? "No recipient selected",
      company: person?.company ?? job?.company ?? "No company",
      roleTitle: job?.title ?? "No role selected",
      channel: channelFor(message.kind),
    }
  })
}

function mapBackendApprovalStatus(status: string): ApprovalStatus {
  switch (status) {
    case "APPROVED":
    case "USER_ACTION_REQUIRED":
      return "approved"
    case "COMPLETED":
      return "completed"
    case "REJECTED":
    case "EXPIRED":
      return "rejected"
    default:
      return "pending"
  }
}

function mapPersonCategory(category: string): PersonCategory {
  if (
    category === "hr" ||
    category === "talent_acquisition" ||
    category === "recruiter" ||
    category === "hiring_manager" ||
    category === "employee"
  ) {
    return category
  }
  return "hiring_manager"
}

function mapOutreachTone(tone: string): Tone {
  if (tone === "direct" || tone === "warm" || tone === "concise") return tone
  if (tone === "friendly") return "warm"
  return "direct"
}

function emptyMatchFallback(): MatchBreakdown {
  return {
    overall: 0,
    technical: 0,
    experience: 0,
    projects: 0,
    education: 0,
    matchedSkills: [],
    missingSkills: [],
    suggestions: [],
    explanation: "Match has not been computed yet.",
  }
}

export const authService = {
  async login(email: string, password: string): Promise<SessionUser> {
    if (!usesMockData()) {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        auth: false,
        body: { email, password },
        schema: authTokensSchema,
      })
      return {
        name: data.user.name,
        email: data.user.email,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
      }
    }
    await wait()
    const session = db.authenticate(email, password)
    if (!session) throw new Error("Email or password does not match an account in this preview.")
    return session
  },

  async signup(input: { name: string; email: string; password: string }): Promise<SessionUser> {
    if (!usesMockData()) {
      const data = await apiRequest("/auth/register", {
        method: "POST",
        auth: false,
        body: { name: input.name, email: input.email, password: input.password },
        schema: authTokensSchema,
      })
      return {
        name: data.user.name,
        email: data.user.email,
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
      }
    }
    await wait()
    return db.registerAccount(input)
  },

  async logout(): Promise<void> {
    if (!usesMockData()) {
      const stored = readStoredAuth()
      if (stored?.refreshToken) {
        await apiRequest("/auth/logout", {
          method: "POST",
          body: { refresh_token: stored.refreshToken },
          schema: messageResponseSchema,
        }).catch(() => undefined)
      }
    }
  },

  async requestPasswordReset(email = "") {
    if (!usesMockData()) {
      return apiRequest("/auth/forgot-password", {
        method: "POST",
        auth: false,
        body: { email },
        schema: messageResponseSchema,
      })
    }
    await wait()
    return {
      message: "If this preview sent mail, a reset link would go out. It does not. Use the sample reset screen to update the password stored in this tab.",
    }
  },

  async resetPassword(input: { email: string; password: string; token: string }) {
    if (!usesMockData()) {
      return apiRequest("/auth/reset-password", {
        method: "POST",
        auth: false,
        body: { token: input.token, new_password: input.password },
        schema: messageResponseSchema,
      })
    }
    await wait()
    if (input.token.trim().length < 8) throw new Error("Reset token is missing.")
    const updated = db.updatePassword(input.email, input.password)
    if (!updated) throw new Error("No preview account uses that email.")
    return { message: "Password updated in this tab. It is not stored on a server." }
  },
}

export const profileService = {
  async get(): Promise<UserProfile> {
    if (!usesMockData()) {
      return apiRequest("/profile", { schema: profileResponseSchema })
    }
    await wait()
    return db.workspaceSnapshot().profile
  },

  async update(profile: UserProfile): Promise<UserProfile> {
    if (!usesMockData()) {
      return apiRequest("/profile", {
        method: "PUT",
        body: profile,
        schema: profileResponseSchema,
      })
    }
    await wait()
    return db.updateProfile(profile)
  },
}

export const resumeService = {
  async list(): Promise<ResumeVersion[]> {
    if (!usesMockData()) {
      const rows = await apiRequest("/resumes", { schema: z.array(resumeResponseSchema) })
      return rows.map((row) => ({
        id: row.id,
        fileName: row.fileName,
        format: row.format,
        sizeLabel: formatBytes(row.sizeBytes),
        addedAt: row.addedAt,
        origin: "backend",
        isConfirmed: row.isConfirmed,
        extraction: row.extraction,
      }))
    }
    await wait()
    return db.workspaceSnapshot().resumes
  },

  async add(input: File | { fileName: string; format: "pdf" | "docx"; sizeLabel: string }): Promise<ResumeVersion> {
    if (!usesMockData()) {
      if (!(input instanceof File)) {
        throw new Error("Please select a PDF or DOCX file to upload.")
      }
      const formData = new FormData()
      formData.append("file", input)
      const row = await apiRequest("/resumes", {
        method: "POST",
        formData,
        schema: resumeResponseSchema,
      })
      return {
        id: row.id,
        fileName: row.fileName,
        format: row.format,
        sizeLabel: formatBytes(row.sizeBytes),
        addedAt: row.addedAt,
        origin: "backend",
        isConfirmed: row.isConfirmed,
        extraction: row.extraction,
      }
    }
    await wait()
    const file =
      input instanceof File
        ? {
            fileName: input.name,
            format: (input.name.split(".").pop()?.toLowerCase() === "docx" ? "docx" : "pdf") as "pdf" | "docx",
            sizeLabel: formatBytes(input.size),
          }
        : input
    return db.addResume(file)
  },

  async confirm(resumeId: string, extraction: ResumeExtraction, applyToProfile = true): Promise<ResumeVersion> {
    if (!usesMockData()) {
      const row = await apiRequest(`/resumes/${resumeId}/confirm`, {
        method: "POST",
        body: { extraction, apply_to_profile: applyToProfile },
        schema: resumeResponseSchema,
      })
      return {
        id: row.id,
        fileName: row.fileName,
        format: row.format,
        sizeLabel: formatBytes(row.sizeBytes),
        addedAt: row.addedAt,
        origin: "backend",
        isConfirmed: row.isConfirmed,
        extraction: row.extraction,
      }
    }
    throw new Error("Resume confirmation is only available when connected to the backend.")
  },
}

export const jobService = {
  async list(): Promise<JobWithMatch[]> {
    if (!usesMockData()) {
      const [jobsPage, matches, apps] = await Promise.all([
        apiRequest("/jobs?limit=100", { schema: jobListResponseSchema }),
        apiRequest("/matches", { schema: z.array(matchResponseSchema) }),
        apiRequest("/applications", { schema: z.array(applicationResponseSchema) }),
      ])
      const matchByJob = new Map(matches.map((m) => [m.jobId, m]))
      const stageByJob = new Map(apps.map((a) => [a.jobId, a.stage]))

      return jobsPage.items.map((job) => ({
        id: job.id,
        title: job.title,
        company: job.company,
        companyAbout: job.companyAbout,
        location: job.location,
        workplace: job.workplace,
        employmentType: job.employmentType,
        experienceLabel: job.experienceLabel,
        yearsRequired: job.yearsRequired,
        salary: job.salary ?? undefined,
        postedAt: job.postedAt,
        summary: job.summary,
        responsibilities: job.responsibilities,
        skills: job.skills,
        saved: job.saved,
        stage: stageByJob.get(job.id) ?? "discovered",
        match: matchByJob.get(job.id) ?? emptyMatchFallback(),
      }))
    }
    await wait()
    return withMatch()
  },

  async get(id: string): Promise<JobWithMatch> {
    if (!usesMockData()) {
      const [job, match, apps] = await Promise.all([
        apiRequest(`/jobs/${id}`, { schema: jobResponseSchema }),
        apiRequest(`/jobs/${id}/match`, { schema: matchResponseSchema }),
        apiRequest("/applications", { schema: z.array(applicationResponseSchema) }),
      ])
      const app = apps.find((a) => a.jobId === id)
      return {
        id: job.id,
        title: job.title,
        company: job.company,
        companyAbout: job.companyAbout,
        location: job.location,
        workplace: job.workplace,
        employmentType: job.employmentType,
        experienceLabel: job.experienceLabel,
        yearsRequired: job.yearsRequired,
        salary: job.salary ?? undefined,
        postedAt: job.postedAt,
        summary: job.summary,
        responsibilities: job.responsibilities,
        skills: job.skills,
        saved: job.saved,
        stage: app?.stage ?? "discovered",
        match,
      }
    }
    await wait()
    const job = withMatch().find((item) => item.id === id)
    if (!job) throw new Error("Role not found in this preview.")
    return job
  },

  async setSaved(id: string, saved: boolean): Promise<JobWithMatch> {
    if (!usesMockData()) {
      await apiRequest(`/jobs/${id}/save`, {
        method: "PATCH",
        body: { saved },
        schema: jobResponseSchema,
      })
      return jobService.get(id)
    }
    await wait()
    db.updateJob(id, { saved })
    const job = withMatch().find((item) => item.id === id)
    if (!job) throw new Error("Role not found in this preview.")
    return job
  },

  async setStage(id: string, stage: Job["stage"]): Promise<JobWithMatch> {
    if (!usesMockData()) {
      const apps = await apiRequest("/applications", { schema: z.array(applicationResponseSchema) })
      const app = apps.find((a) => a.jobId === id)
      if (!app) throw new Error("Application record not found for this job.")
      await apiRequest(`/applications/${app.id}`, {
        method: "PATCH",
        body: { stage },
        schema: applicationResponseSchema,
      })
      return jobService.get(id)
    }
    await wait()
    db.updateJob(id, { stage })
    const job = withMatch().find((item) => item.id === id)
    if (!job) throw new Error("Role not found in this preview.")
    return job
  },
}

export const matchingService = {
  async get(jobId: string): Promise<MatchBreakdown> {
    if (!usesMockData()) {
      return apiRequest(`/jobs/${jobId}/match`, { schema: matchResponseSchema })
    }
    const job = await jobService.get(jobId)
    return job.match
  },
}

export const peopleService = {
  async list(): Promise<Person[]> {
    if (!usesMockData()) {
      const page = await apiRequest("/people?limit=100", { schema: peopleListResponseSchema })
      return page.items.map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        category: mapPersonCategory(p.category),
        company: p.company,
        location: p.location,
        relevance: p.relevance,
        relevanceNote: p.relevanceNote,
        source: p.sources[0]?.providerName ?? "Public directory",
        fictional: false,
      }))
    }
    await wait()
    return db.workspaceSnapshot().people
  },

  async get(id: string): Promise<Person> {
    if (!usesMockData()) {
      const p = await apiRequest(`/people/${id}`, { schema: personResponseSchema })
      return {
        id: p.id,
        name: p.name,
        role: p.role,
        category: mapPersonCategory(p.category),
        company: p.company,
        location: p.location,
        relevance: p.relevance,
        relevanceNote: p.relevanceNote,
        source: p.sources[0]?.providerName ?? "Public directory",
        fictional: false,
      }
    }
    await wait()
    const person = db.workspaceSnapshot().people.find((item) => item.id === id)
    if (!person) throw new Error("Profile not found in the sample directory.")
    return person
  },
}

export const outreachService = {
  async list(): Promise<OutreachDraft[]> {
    if (!usesMockData()) {
      const rows = await apiRequest("/outreach", { schema: z.array(outreachDraftResponseSchema) })
      return rows.map((d) => ({
        id: d.id,
        kind: d.kind,
        tone: mapOutreachTone(d.tone),
        personId: d.contactId,
        jobId: d.jobId,
        subject: d.subject,
        body: d.body,
        createdAt: d.createdAt,
        variant: d.currentVersion,
      }))
    }
    await wait()
    return db.workspaceSnapshot().messages
  },

  async save(input: Omit<OutreachDraft, "id" | "createdAt"> & { id?: string }): Promise<OutreachDraft> {
    if (!usesMockData()) {
      const row = input.id
        ? await apiRequest(`/outreach/${input.id}`, {
            method: "PUT",
            body: { subject: input.subject, body: input.body, tone: input.tone },
            schema: outreachDraftResponseSchema,
          })
        : await apiRequest("/outreach/generate", {
            method: "POST",
            body: {
              kind: input.kind,
              tone: input.tone,
              contactId: input.personId,
              jobId: input.jobId,
              variant: input.variant,
              customSubject: input.subject,
              customBody: input.body,
            },
            schema: outreachDraftResponseSchema,
          })

      if (!input.id) {
        await apiRequest("/approvals", {
          method: "POST",
          body: { draftId: row.id },
          schema: approvalResponseSchema,
        })
      }

      return {
        id: row.id,
        kind: row.kind,
        tone: mapOutreachTone(row.tone),
        personId: row.contactId,
        jobId: row.jobId,
        subject: row.subject,
        body: row.body,
        createdAt: row.createdAt,
        variant: row.currentVersion,
      }
    }
    await wait()
    return db.saveDraft(input)
  },
}

export const applicationService = {
  async board() {
    return jobService.list()
  },
  async move(id: string, stage: JobWithMatch["stage"]) {
    return jobService.setStage(id, stage)
  },
}

export const followUpService = {
  async list() {
    if (!usesMockData()) {
      const rows = await apiRequest("/follow-ups", { schema: z.array(followUpResponseSchema) })
      return rows.map((item) => ({
        id: item.id,
        company: item.company,
        contactName: item.contactName,
        personId: item.contactId,
        jobId: item.jobId,
        dueOn: item.dueOn,
        note: item.note,
        suggestedMessage: item.suggestedMessage,
        completed: item.completed,
        status: item.status,
      }))
    }
    await wait()
    return db.workspaceSnapshot().followUps.map((item) => ({ ...item, status: followUpStatus(item) }))
  },

  async create(input: Parameters<typeof db.createFollowUp>[0]) {
    if (!usesMockData()) {
      const item = await apiRequest("/follow-ups", {
        method: "POST",
        body: input,
        schema: followUpResponseSchema,
      })
      return {
        id: item.id,
        company: item.company,
        contactName: item.contactName,
        personId: item.contactId,
        jobId: item.jobId,
        dueOn: item.dueOn,
        note: item.note,
        suggestedMessage: item.suggestedMessage,
        completed: item.completed,
      }
    }
    await wait()
    return db.createFollowUp(input)
  },

  async complete(id: string, completed: boolean) {
    if (!usesMockData()) {
      return apiRequest(`/follow-ups/${id}`, {
        method: "PATCH",
        body: { completed },
        schema: followUpResponseSchema,
      })
    }
    await wait()
    return db.patchFollowUp(id, { completed })
  },

  async snooze(id: string) {
    if (!usesMockData()) {
      return apiRequest(`/follow-ups/${id}/snooze`, {
        method: "POST",
        schema: followUpResponseSchema,
      })
    }
    await wait()
    return db.snoozeFollowUp(id)
  },
}

export const approvalService = {
  async list(): Promise<ApprovalView[]> {
    if (!usesMockData()) {
      const rows = await apiRequest("/approvals", { schema: z.array(approvalResponseSchema) })
      return rows.map((row) => ({
        id: row.id,
        messageId: row.draftId,
        status: mapBackendApprovalStatus(row.status),
        destinationUrl: row.destinationUrl,
        personName: row.personName,
        company: row.company,
        roleTitle: row.roleTitle,
        channel: row.channel,
        message: {
          id: row.draftId,
          kind: row.actionType as OutreachDraft["kind"],
          tone: "direct",
          personId: row.contactId,
          jobId: null,
          subject: row.subject,
          body: row.body,
          createdAt: row.createdAt,
          variant: 0,
        },
      }))
    }
    await wait()
    return approvalViews()
  },

  async saveBody(messageId: string, body: string, subject: string) {
    if (!usesMockData()) {
      return apiRequest(`/outreach/${messageId}`, {
        method: "PUT",
        body: { subject, body },
        schema: outreachDraftResponseSchema,
      })
    }
    await wait()
    const message = db.workspaceSnapshot().messages.find((item) => item.id === messageId)
    if (!message) throw new Error("Draft not found.")
    return db.saveDraft({ ...message, body, subject })
  },

  async setStatus(id: string, status: ApprovalStatus) {
    if (!usesMockData()) {
      const action = status === "approved" ? "approve" : status === "rejected" ? "reject" : "complete"
      return apiRequest(`/approvals/${id}/${action}`, {
        method: "POST",
        schema: approvalResponseSchema,
      })
    }
    await wait()
    return db.setApprovalStatus(id, status)
  },

  async prepareAction(id: string) {
    if (!usesMockData()) {
      return apiRequest(`/approvals/${id}/prepare-action`, {
        method: "POST",
        schema: prepareActionResponseSchema,
      })
    }
    return null
  },
}

export const analyticsService = {
  async get(): Promise<AnalyticsSnapshot> {
    if (!usesMockData()) {
      const data = await apiRequest("/analytics", { schema: analyticsResponseSchema })
      return {
        byStage: data.byStage,
        followUps: data.followUps,
        matchBands: data.matchBands,
        saved: data.savedJobs,
        drafts: data.outreachDrafts,
        approvalRate: Math.round(data.approvalRate),
        illustrative: {
          note: "Time-series history charts are unavailable until historical snapshots accumulate.",
          discovery: [],
          responseRate: [],
          outreach: [],
        },
      }
    }
    await wait()
    const jobs = withMatch()
    const followUps = db.workspaceSnapshot().followUps
    const approvals = db.workspaceSnapshot().approvals
    const bands = [
      { band: "80–100", count: jobs.filter((job) => job.match.overall >= 80).length },
      { band: "60–79", count: jobs.filter((job) => job.match.overall >= 60 && job.match.overall < 80).length },
      { band: "40–59", count: jobs.filter((job) => job.match.overall >= 40 && job.match.overall < 60).length },
      { band: "Under 40", count: jobs.filter((job) => job.match.overall < 40).length },
    ]
    const approved = approvals.filter((item) => item.status === "approved" || item.status === "completed").length
    return {
      byStage: STAGES.map((stage) => ({
        stage: stage.id,
        label: stage.label,
        count: jobs.filter((job) => job.stage === stage.id).length,
      })),
      followUps: {
        upcoming: followUps.filter((item) => followUpStatus(item) === "upcoming").length,
        overdue: followUps.filter((item) => followUpStatus(item) === "overdue").length,
        completed: followUps.filter((item) => item.completed).length,
      },
      matchBands: bands,
      saved: jobs.filter((job) => job.saved).length,
      drafts: approvals.length,
      approvalRate: approvals.length === 0 ? 0 : Math.round((approved / approvals.length) * 100),
      illustrative,
    }
  },
}

export const settingsService = {
  async get(): Promise<UserSettings> {
    if (!usesMockData()) {
      return apiRequest("/settings", { schema: userSettingsSchema })
    }
    await wait()
    return db.workspaceSnapshot().settings
  },

  async update(settings: UserSettings): Promise<UserSettings> {
    if (!usesMockData()) {
      return apiRequest("/settings", {
        method: "PUT",
        body: settings,
        schema: userSettingsSchema,
      })
    }
    await wait()
    return db.updateSettings(settings)
  },

  async deleteAccount(email: string) {
    if (!usesMockData()) {
      await apiRequest("/auth/me", {
        method: "DELETE",
        schema: messageResponseSchema,
      })
      return
    }
    await wait()
    db.removeAccount(email)
  },
}

export const activityService = {
  async list(): Promise<ActivityItem[]> {
    if (!usesMockData()) {
      const rows = await apiRequest("/activity", { schema: z.array(activityLogResponseSchema) })
      return rows.map((row) => ({
        id: row.id,
        text: row.summary,
        at: row.createdAt,
      }))
    }
    await wait()
    return db.workspaceSnapshot().activity
  },
}
