import { buildMatch } from "@/lib/matching"
import { followUpStatus } from "@/lib/date"
import { channelFor } from "@/lib/outreach"
import { STAGES } from "@/constants/labels"
import type { AnalyticsSnapshot, ApprovalView, JobWithMatch } from "@/types/domain"
import * as db from "@/mocks/db"
import { assertMock, wait } from "@/services/runtime"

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

export const authService = {
  async login(email: string, password: string) {
    assertMock()
    await wait()
    const session = db.authenticate(email, password)
    if (!session) throw new Error("Email or password does not match an account in this preview.")
    return session
  },
  async signup(input: { name: string; email: string; password: string }) {
    assertMock()
    await wait()
    return db.registerAccount(input)
  },
  async requestPasswordReset() {
    assertMock()
    await wait()
    return {
      message: "If this preview sent mail, a reset link would go out. It does not. Use the sample reset screen to update the password stored in this tab.",
    }
  },
  async resetPassword(input: { email: string; password: string; token: string }) {
    assertMock()
    await wait()
    if (input.token.trim().length < 8) throw new Error("Reset token is missing.")
    const updated = db.updatePassword(input.email, input.password)
    if (!updated) throw new Error("No preview account uses that email.")
    return { message: "Password updated in this tab. It is not stored on a server." }
  },
}

export const profileService = {
  async get() {
    assertMock()
    await wait()
    return db.workspaceSnapshot().profile
  },
  async update(profile: Parameters<typeof db.updateProfile>[0]) {
    assertMock()
    await wait()
    return db.updateProfile(profile)
  },
}

export const resumeService = {
  async list() {
    assertMock()
    await wait()
    return db.workspaceSnapshot().resumes
  },
  async add(file: { fileName: string; format: "pdf" | "docx"; sizeLabel: string }) {
    assertMock()
    await wait()
    return db.addResume(file)
  },
}

export const jobService = {
  async list() {
    assertMock()
    await wait()
    return withMatch()
  },
  async get(id: string) {
    assertMock()
    await wait()
    const job = withMatch().find((item) => item.id === id)
    if (!job) throw new Error("Role not found in this preview.")
    return job
  },
  async setSaved(id: string, saved: boolean) {
    assertMock()
    await wait()
    db.updateJob(id, { saved })
    const job = withMatch().find((item) => item.id === id)
    if (!job) throw new Error("Role not found in this preview.")
    return job
  },
  async setStage(id: string, stage: JobWithMatch["stage"]) {
    assertMock()
    await wait()
    db.updateJob(id, { stage })
    const job = withMatch().find((item) => item.id === id)
    if (!job) throw new Error("Role not found in this preview.")
    return job
  },
}

export const matchingService = {
  async get(jobId: string) {
    const job = await jobService.get(jobId)
    return job.match
  },
}

export const peopleService = {
  async list() {
    assertMock()
    await wait()
    return db.workspaceSnapshot().people
  },
  async get(id: string) {
    assertMock()
    await wait()
    const person = db.workspaceSnapshot().people.find((item) => item.id === id)
    if (!person) throw new Error("Profile not found in the sample directory.")
    return person
  },
}

export const outreachService = {
  async list() {
    assertMock()
    await wait()
    return db.workspaceSnapshot().messages
  },
  async save(input: Parameters<typeof db.saveDraft>[0]) {
    assertMock()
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
    assertMock()
    await wait()
    return db.workspaceSnapshot().followUps.map((item) => ({ ...item, status: followUpStatus(item) }))
  },
  async create(input: Parameters<typeof db.createFollowUp>[0]) {
    assertMock()
    await wait()
    return db.createFollowUp(input)
  },
  async complete(id: string, completed: boolean) {
    assertMock()
    await wait()
    return db.patchFollowUp(id, { completed })
  },
  async snooze(id: string) {
    assertMock()
    await wait()
    return db.snoozeFollowUp(id)
  },
}

export const approvalService = {
  async list() {
    assertMock()
    await wait()
    return approvalViews()
  },
  async saveBody(messageId: string, body: string, subject: string) {
    assertMock()
    await wait()
    const message = db.workspaceSnapshot().messages.find((item) => item.id === messageId)
    if (!message) throw new Error("Draft not found.")
    return db.saveDraft({ ...message, body, subject })
  },
  async setStatus(id: string, status: Parameters<typeof db.setApprovalStatus>[1]) {
    assertMock()
    await wait()
    return db.setApprovalStatus(id, status)
  },
}

export const analyticsService = {
  async get(): Promise<AnalyticsSnapshot> {
    assertMock()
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
  async get() {
    assertMock()
    await wait()
    return db.workspaceSnapshot().settings
  },
  async update(settings: Parameters<typeof db.updateSettings>[0]) {
    assertMock()
    await wait()
    return db.updateSettings(settings)
  },
  async deleteAccount(email: string) {
    assertMock()
    await wait()
    db.removeAccount(email)
  },
}

export const activityService = {
  async list() {
    assertMock()
    await wait()
    return db.workspaceSnapshot().activity
  },
}
