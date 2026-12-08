import type { ApplicationStage, EmploymentType, OutreachKind, PersonCategory, Tone, Workplace } from "@/types/domain"

export const STAGES: { id: ApplicationStage; label: string }[] = [
  { id: "discovered", label: "Discovered" },
  { id: "interested", label: "Interested" },
  { id: "ready", label: "Ready to Apply" },
  { id: "applied", label: "Applied" },
  { id: "recruiter_contacted", label: "Recruiter Contacted" },
  { id: "interview_scheduled", label: "Interview Scheduled" },
  { id: "interview_completed", label: "Interview Completed" },
  { id: "offer_received", label: "Offer Received" },
  { id: "rejected", label: "Rejected" },
  { id: "archived", label: "Archived" },
]

export const STAGE_LABEL: Record<ApplicationStage, string> = Object.fromEntries(
  STAGES.map((stage) => [stage.id, stage.label]),
) as Record<ApplicationStage, string>

export const WORKPLACE_LABEL: Record<Workplace, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
}

export const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  "full-time": "Full-time",
  "part-time": "Part-time",
  contract: "Contract",
  internship: "Internship",
}

export const PERSON_CATEGORY_LABEL: Record<PersonCategory, string> = {
  hr: "HR",
  talent_acquisition: "Talent acquisition",
  recruiter: "Recruiter",
  hiring_manager: "Hiring manager",
  employee: "Employee",
}

export const OUTREACH_LABEL: Record<OutreachKind, string> = {
  connection: "LinkedIn connection request",
  recruiter: "Recruiter message",
  hr: "HR message",
  referral: "Referral request",
  application_email: "Job application email",
  follow_up: "Follow-up message",
  thank_you: "Thank-you message",
}

export const TONE_LABEL: Record<Tone, string> = {
  direct: "Direct",
  warm: "Warm",
  concise: "Concise",
}

export const OUTREACH_KINDS = Object.keys(OUTREACH_LABEL) as OutreachKind[]
export const TONES = Object.keys(TONE_LABEL) as Tone[]
export const EMPLOYMENT_TYPES = Object.keys(EMPLOYMENT_LABEL) as EmploymentType[]
export const PERSON_CATEGORIES = Object.keys(PERSON_CATEGORY_LABEL) as PersonCategory[]
