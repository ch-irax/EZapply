export type Workplace = "remote" | "hybrid" | "onsite"
export type EmploymentType = "full-time" | "part-time" | "contract" | "internship"

export type ApplicationStage =
  | "discovered"
  | "interested"
  | "ready"
  | "applied"
  | "recruiter_contacted"
  | "interview_scheduled"
  | "interview_completed"
  | "offer_received"
  | "rejected"
  | "archived"

export type PersonCategory = "hr" | "talent_acquisition" | "recruiter" | "hiring_manager" | "employee"

export type OutreachKind =
  | "connection"
  | "recruiter"
  | "hr"
  | "referral"
  | "application_email"
  | "follow_up"
  | "thank_you"

export type Tone = "direct" | "warm" | "concise"
export type ApprovalStatus = "pending" | "approved" | "rejected" | "completed"
export type Channel = "linkedin" | "email"
export type ThemeChoice = "light" | "dark" | "system"

export type SessionUser = {
  name: string
  email: string
  accessToken?: string
  refreshToken?: string
}

export type EducationItem = {
  id: string
  school: string
  credential: string
  year: string
}

export type ExperienceItem = {
  id: string
  company: string
  title: string
  start: string
  end: string
  summary: string
}

export type ProjectItem = {
  id: string
  name: string
  summary: string
  url: string
}

export type CertificationItem = {
  id: string
  name: string
  issuer: string
  year: string
}

export type UserProfile = {
  firstName: string
  lastName: string
  headline: string
  email: string
  phone: string
  location: string
  summary: string
  yearsOfExperience: number
  skills: string[]
  education: EducationItem[]
  experience: ExperienceItem[]
  projects: ProjectItem[]
  certifications: CertificationItem[]
  links: {
    linkedin: string
    github: string
    portfolio: string
  }
  preferences: {
    roles: string[]
    locations: string[]
    employmentTypes: EmploymentType[]
    salaryNote: string
  }
}

export type Job = {
  id: string
  title: string
  company: string
  companyAbout: string
  location: string
  workplace: Workplace
  employmentType: EmploymentType
  experienceLabel: string
  yearsRequired: number
  salary?: string
  postedAt: string
  summary: string
  responsibilities: string[]
  skills: string[]
  saved: boolean
  stage: ApplicationStage
}

export type MatchBreakdown = {
  overall: number
  technical: number
  experience: number
  projects: number
  education: number
  matchedSkills: string[]
  missingSkills: string[]
  suggestions: string[]
  explanation: string
}

export type JobWithMatch = Job & { match: MatchBreakdown }

export type Person = {
  id: string
  name: string
  role: string
  category: PersonCategory
  company: string
  location: string
  relevance: number
  relevanceNote: string
  source: string
  fictional: boolean
}

export type OutreachDraft = {
  id: string
  kind: OutreachKind
  tone: Tone
  personId: string | null
  jobId: string | null
  subject: string
  body: string
  createdAt: string
  variant: number
}

export type ApprovalItem = {
  id: string
  messageId: string
  status: ApprovalStatus
  destinationUrl?: string | null
}

export type ApprovalView = ApprovalItem & {
  message: OutreachDraft
  personName: string
  company: string
  roleTitle: string
  channel: Channel
}

export type FollowUp = {
  id: string
  company: string
  contactName: string
  personId: string | null
  jobId: string | null
  dueOn: string
  note: string
  suggestedMessage: string
  completed: boolean
}

export type ResumeExtraction = {
  notice: string
  skills: string[]
  experience: { title: string; company: string; summary: string }[]
  education: { credential: string; school: string }[]
  projects: { name: string; summary: string }[]
}

export type ResumeVersion = {
  id: string
  fileName: string
  format: "pdf" | "docx"
  sizeLabel: string
  addedAt: string
  origin: "sample" | "local" | "backend"
  isConfirmed?: boolean
  extraction: ResumeExtraction | null
}

export type ActivityItem = {
  id: string
  text: string
  at: string
}

export type UserSettings = {
  notifications: {
    jobs: boolean
    followUps: boolean
    approvals: boolean
    productUpdates: boolean
  }
  privacy: {
    retainDraftsInSession: boolean
    shareUsagePreview: boolean
  }
}

export type JobFilters = {
  query: string
  workplace: Workplace | "any"
  employmentType: EmploymentType | "any"
  location: string
  savedOnly: boolean
  minMatch: number
  sort: "match" | "newest"
}

export type AnalyticsSnapshot = {
  byStage: { stage: ApplicationStage; label: string; count: number }[]
  followUps: { upcoming: number; overdue: number; completed: number }
  matchBands: { band: string; count: number }[]
  saved: number
  approvalRate: number
  drafts: number
  illustrative: {
    note: string
    discovery: { month: string; jobs: number }[]
    responseRate: { month: string; rate: number }[]
    outreach: { week: string; drafts: number; approved: number }[]
  }
}
