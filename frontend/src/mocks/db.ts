import { STAGE_LABEL } from "@/constants/labels"
import { addDaysISO } from "@/lib/date"
import { newId } from "@/lib/utils"
import type {
  ApplicationStage,
  ApprovalStatus,
  FollowUp,
  OutreachDraft,
  ResumeVersion,
  SessionUser,
  UserProfile,
  UserSettings,
} from "@/types/domain"
import { createSeed, type Account } from "@/mocks/seed"

let state = createSeed()

export function resetDb() {
  state = createSeed()
}

export function workspaceSnapshot() {
  return {
    profile: structuredClone(state.profile),
    jobs: structuredClone(state.jobs),
    people: structuredClone(state.people),
    messages: structuredClone(state.messages),
    approvals: structuredClone(state.approvals),
    followUps: structuredClone(state.followUps),
    resumes: structuredClone(state.resumes),
    activity: structuredClone(state.activity),
    settings: structuredClone(state.settings),
  }
}

function pushActivity(text: string) {
  state.activity.unshift({ id: newId(), text, at: new Date().toISOString() })
  state.activity = state.activity.slice(0, 24)
}

export function authenticate(email: string, password: string): SessionUser | null {
  const account = state.accounts.find((item) => item.email.toLowerCase() === email.trim().toLowerCase())
  if (!account || account.password !== password) return null
  return { name: account.name, email: account.email }
}

export function registerAccount(input: Account): SessionUser {
  const exists = state.accounts.some((item) => item.email.toLowerCase() === input.email.trim().toLowerCase())
  if (exists) throw new Error("An account in this preview already uses that email.")
  const account = { name: input.name.trim(), email: input.email.trim(), password: input.password }
  state.accounts.push(account)
  pushActivity(`Created a preview session for ${account.name}`)
  return { name: account.name, email: account.email }
}

export function removeAccount(email: string) {
  state.accounts = state.accounts.filter((item) => item.email.toLowerCase() !== email.trim().toLowerCase())
  pushActivity("Recorded an account deletion for this preview")
}

export function updatePassword(email: string, password: string) {
  const account = state.accounts.find((item) => item.email.toLowerCase() === email.trim().toLowerCase())
  if (!account) return false
  account.password = password
  return true
}

export function updateProfile(profile: UserProfile) {
  state.profile = structuredClone(profile)
  const account = state.accounts.find((item) => item.email.toLowerCase() === profile.email.toLowerCase())
  if (account) account.name = `${profile.firstName} ${profile.lastName}`.trim()
  pushActivity("Updated the career profile")
  return structuredClone(state.profile)
}

export function updateJob(id: string, patch: Partial<Pick<import("@/types/domain").Job, "saved" | "stage">>) {
  const job = state.jobs.find((item) => item.id === id)
  if (!job) throw new Error("Role not found in this preview.")
  if (patch.saved !== undefined && patch.saved !== job.saved) {
    job.saved = patch.saved
    pushActivity(job.saved ? `Saved ${job.title} at ${job.company}` : `Removed ${job.title} from saved roles`)
  }
  if (patch.stage && patch.stage !== job.stage) {
    job.stage = patch.stage
    pushActivity(`Moved ${job.title} to ${STAGE_LABEL[patch.stage]}`)
  }
  return structuredClone(job)
}

export function saveDraft(input: Omit<OutreachDraft, "id" | "createdAt"> & { id?: string }) {
  if (input.id) {
    const existing = state.messages.find((item) => item.id === input.id)
    if (!existing) throw new Error("Draft not found.")
    const approval = state.approvals.find((item) => item.messageId === existing.id)
    if (approval && (approval.status === "rejected" || approval.status === "completed")) {
      throw new Error("This draft is closed.")
    }
    existing.kind = input.kind
    existing.tone = input.tone
    existing.personId = input.personId
    existing.jobId = input.jobId
    existing.subject = input.subject
    existing.body = input.body
    existing.variant = input.variant
    pushActivity("Updated an outreach draft")
    return structuredClone(existing)
  }
  const draft: OutreachDraft = {
    id: newId(),
    kind: input.kind,
    tone: input.tone,
    personId: input.personId,
    jobId: input.jobId,
    subject: input.subject,
    body: input.body,
    variant: input.variant,
    createdAt: new Date().toISOString(),
  }
  state.messages.unshift(draft)
  state.approvals.unshift({ id: newId(), messageId: draft.id, status: "pending" })
  pushActivity("Saved an outreach draft for approval")
  return structuredClone(draft)
}

const transitions: Record<ApprovalStatus, ApprovalStatus[]> = {
  pending: ["approved", "rejected"],
  approved: ["completed"],
  rejected: [],
  completed: [],
}

export function setApprovalStatus(id: string, status: ApprovalStatus) {
  const approval = state.approvals.find((item) => item.id === id)
  if (!approval) throw new Error("Draft not found.")
  if (!transitions[approval.status].includes(status)) throw new Error("That draft cannot move to this status.")
  approval.status = status
  pushActivity(status === "completed" ? "Marked a message as sent by you" : `Set a draft to ${status}`)
  return structuredClone(approval)
}

export function createFollowUp(input: { company: string; contactName: string; dueOn: string; note: string }) {
  const item: FollowUp = {
    id: newId(),
    company: input.company.trim(),
    contactName: input.contactName.trim(),
    personId: null,
    jobId: null,
    dueOn: input.dueOn,
    note: input.note.trim(),
    suggestedMessage: `Hello ${input.contactName.split(" ")[0]} — a short follow-up about ${input.company}. I will send this myself if I still need to.`,
    completed: false,
  }
  state.followUps.unshift(item)
  pushActivity(`Added a follow-up for ${item.company}`)
  return structuredClone(item)
}

export function patchFollowUp(id: string, patch: Partial<Pick<FollowUp, "completed" | "dueOn" | "note">>) {
  const item = state.followUps.find((entry) => entry.id === id)
  if (!item) throw new Error("Follow-up not found.")
  if (patch.completed !== undefined) item.completed = patch.completed
  if (patch.dueOn) item.dueOn = patch.dueOn
  if (patch.note !== undefined) item.note = patch.note
  if (patch.completed === true) pushActivity(`Completed a follow-up for ${item.company}`)
  if (patch.dueOn) pushActivity(`Updated the date for ${item.company}`)
  return structuredClone(item)
}

export function snoozeFollowUp(id: string) {
  return patchFollowUp(id, { dueOn: addDaysISO(3), completed: false })
}

export function addResume(file: { fileName: string; format: "pdf" | "docx"; sizeLabel: string }) {
  const item: ResumeVersion = {
    id: newId(),
    fileName: file.fileName,
    format: file.format,
    sizeLabel: file.sizeLabel,
    addedAt: new Date().toISOString(),
    origin: "local",
    extraction: null,
  }
  state.resumes.unshift(item)
  pushActivity(`Stored ${file.fileName} in this preview`)
  return structuredClone(item)
}

export function updateSettings(patch: UserSettings) {
  state.settings = structuredClone(patch)
  pushActivity("Updated settings in this preview")
  return structuredClone(state.settings)
}

export function stageLabel(stage: ApplicationStage) {
  return STAGE_LABEL[stage]
}
