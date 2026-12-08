import { z } from "zod"

export const authTokensSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_in: z.number(),
  user: z.object({
    id: z.string(),
    name: z.string(),
    email: z.string(),
  }),
})

export const messageResponseSchema = z.object({
  message: z.string(),
})

export const profileResponseSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  headline: z.string(),
  email: z.string(),
  phone: z.string(),
  location: z.string(),
  summary: z.string(),
  yearsOfExperience: z.number(),
  skills: z.array(z.string()),
  education: z.array(
    z.object({
      id: z.string(),
      school: z.string(),
      credential: z.string(),
      year: z.string(),
    }),
  ),
  experience: z.array(
    z.object({
      id: z.string(),
      company: z.string(),
      title: z.string(),
      start: z.string(),
      end: z.string(),
      summary: z.string(),
    }),
  ),
  projects: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      summary: z.string(),
      url: z.string(),
    }),
  ),
  certifications: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      issuer: z.string(),
      year: z.string(),
    }),
  ),
  links: z.object({
    linkedin: z.string(),
    github: z.string(),
    portfolio: z.string(),
  }),
  preferences: z.object({
    roles: z.array(z.string()),
    locations: z.array(z.string()),
    employmentTypes: z.array(z.enum(["full-time", "part-time", "contract", "internship"])),
    salaryNote: z.string(),
  }),
})

export const resumeResponseSchema = z.object({
  id: z.string(),
  fileName: z.string(),
  format: z.enum(["pdf", "docx"]),
  sizeBytes: z.number(),
  versionNumber: z.number(),
  isConfirmed: z.boolean(),
  addedAt: z.string(),
  extraction: z
    .object({
      notice: z.string(),
      skills: z.array(z.string()),
      experience: z.array(z.object({ title: z.string(), company: z.string(), summary: z.string() })),
      education: z.array(z.object({ credential: z.string(), school: z.string() })),
      projects: z.array(z.object({ name: z.string(), summary: z.string() })),
    })
    .nullable(),
})

export const jobResponseSchema = z.object({
  id: z.string(),
  title: z.string(),
  company: z.string(),
  companyAbout: z.string(),
  location: z.string(),
  workplace: z.enum(["remote", "hybrid", "onsite"]),
  employmentType: z.enum(["full-time", "part-time", "contract", "internship"]),
  experienceLabel: z.string(),
  yearsRequired: z.number(),
  salary: z.string().nullable().optional(),
  postedAt: z.string(),
  summary: z.string(),
  responsibilities: z.array(z.string()),
  skills: z.array(z.string()),
  saved: z.boolean(),
})

export const jobListResponseSchema = z.object({
  items: z.array(jobResponseSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
})

export const matchResponseSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  overall: z.number(),
  technical: z.number(),
  experience: z.number(),
  projects: z.number(),
  education: z.number(),
  matchedSkills: z.array(z.string()),
  missingSkills: z.array(z.string()),
  suggestions: z.array(z.string()),
  explanation: z.string(),
})

export const applicationResponseSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  stage: z.enum([
    "discovered",
    "interested",
    "ready",
    "applied",
    "recruiter_contacted",
    "interview_scheduled",
    "interview_completed",
    "offer_received",
    "rejected",
    "archived",
  ]),
})

export const personResponseSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  category: z.string(),
  company: z.string(),
  location: z.string(),
  relevance: z.number(),
  relevanceNote: z.string(),
  sources: z.array(
    z.object({
      providerName: z.string(),
      sourceUrl: z.string().nullable(),
      verifiedAt: z.string().nullable(),
    }),
  ),
})

export const peopleListResponseSchema = z.object({
  items: z.array(personResponseSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
})

export const outreachDraftResponseSchema = z.object({
  id: z.string(),
  kind: z.enum(["connection", "recruiter", "hr", "referral", "application_email", "follow_up", "thank_you"]),
  tone: z.string(),
  channel: z.enum(["linkedin", "email"]),
  contactId: z.string().nullable(),
  jobId: z.string().nullable(),
  subject: z.string(),
  body: z.string(),
  currentVersion: z.number(),
  createdAt: z.string(),
})

export const approvalResponseSchema = z.object({
  id: z.string(),
  draftId: z.string(),
  contactId: z.string().nullable(),
  actionType: z.string(),
  channel: z.enum(["linkedin", "email"]),
  status: z.string(),
  subject: z.string(),
  body: z.string(),
  personName: z.string(),
  company: z.string(),
  roleTitle: z.string(),
  destinationUrl: z.string().nullable(),
  createdAt: z.string(),
})

export const prepareActionResponseSchema = z.object({
  approvalId: z.string(),
  status: z.string(),
  channel: z.enum(["linkedin", "email"]),
  subject: z.string(),
  body: z.string(),
  destinationUrl: z.string(),
  manualExecutionNotice: z.string(),
})

export const followUpResponseSchema = z.object({
  id: z.string(),
  company: z.string(),
  contactName: z.string(),
  contactId: z.string().nullable(),
  jobId: z.string().nullable(),
  dueOn: z.string(),
  note: z.string(),
  suggestedMessage: z.string(),
  completed: z.boolean(),
  status: z.enum(["upcoming", "overdue", "completed"]),
})

export const analyticsResponseSchema = z.object({
  savedJobs: z.number(),
  outreachDrafts: z.number(),
  approvalRate: z.number(),
  byStage: z.array(
    z.object({
      stage: z.enum([
        "discovered",
        "interested",
        "ready",
        "applied",
        "recruiter_contacted",
        "interview_scheduled",
        "interview_completed",
        "offer_received",
        "rejected",
        "archived",
      ]),
      label: z.string(),
      count: z.number(),
    }),
  ),
  followUps: z.object({
    upcoming: z.number(),
    overdue: z.number(),
    completed: z.number(),
  }),
  matchBands: z.array(
    z.object({
      band: z.string(),
      count: z.number(),
    }),
  ),
})

export const activityLogResponseSchema = z.object({
  id: z.string(),
  eventType: z.string(),
  summary: z.string(),
  createdAt: z.string(),
})

export const userSettingsSchema = z.object({
  notifications: z.object({
    jobs: z.boolean(),
    followUps: z.boolean(),
    approvals: z.boolean(),
    productUpdates: z.boolean(),
  }),
  privacy: z.object({
    retainDraftsInSession: z.boolean(),
    shareUsagePreview: z.boolean(),
  }),
})
