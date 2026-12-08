import { describe, expect, it } from "vitest"
import { dueLabel } from "@/lib/date"
import { filterJobs } from "@/lib/jobs"
import { buildMatch } from "@/lib/matching"
import { composeMessage } from "@/lib/messages"
import { loginSchema } from "@/lib/schemas"
import { registerAccount, resetDb, workspaceSnapshot } from "@/mocks/db"
import type { Job, JobWithMatch, UserProfile } from "@/types/domain"

const profile: UserProfile = {
  firstName: "Aria",
  lastName: "Sen",
  headline: "Engineer",
  email: "aria.sen@example.com",
  phone: "",
  location: "Bengaluru",
  summary: "I build React and TypeScript products with PostgreSQL and accessibility in mind every day.",
  yearsOfExperience: 4,
  skills: ["TypeScript", "React"],
  education: [{ id: "e", school: "RV", credential: "B.Tech", year: "2021" }],
  experience: [],
  projects: [{ id: "p", name: "Desk", summary: "A React tool for hiring stages.", url: "" }],
  certifications: [],
  links: { linkedin: "", github: "", portfolio: "" },
  preferences: { roles: ["Frontend engineer"], locations: ["Remote"], employmentTypes: ["full-time"], salaryNote: "" },
}

const job: Job = {
  id: "job",
  title: "Frontend engineer",
  company: "Northline",
  companyAbout: "Transit planning.",
  location: "Bengaluru",
  workplace: "hybrid",
  employmentType: "full-time",
  experienceLabel: "4+ years",
  yearsRequired: 4,
  postedAt: "2026-12-01",
  summary: "Build the planner.",
  responsibilities: ["Ship features"],
  skills: ["TypeScript", "React", "Go"],
  saved: false,
  stage: "discovered",
}

describe("preview logic", () => {
  it("explains a match without calling it AI", () => {
    const match = buildMatch(profile, { ...job })
    expect(match.matchedSkills).toEqual(["TypeScript", "React"])
    expect(match.missingSkills).toEqual(["Go"])
    expect(match.technical).toBe(67)
    expect(match.explanation).toContain("not an AI")
    expect(match.overall).toBeGreaterThan(0)
    expect(match.overall).toBeLessThanOrEqual(100)
  })

  it("filters saved roles by the minimum match", () => {
    const rows: JobWithMatch[] = [
      { ...job, id: "a", saved: true, match: emptyMatch(80) },
      { ...job, id: "b", saved: false, match: emptyMatch(90) },
    ]
    const result = filterJobs(rows, {
      query: "",
      workplace: "any",
      employmentType: "any",
      location: "any",
      savedOnly: true,
      minMatch: 70,
      sort: "match",
    })
    expect(result.map((item) => item.id)).toEqual(["a"])
  })

  it("labels follow-up dates from a fixed day", () => {
    const today = new Date(2026, 11, 8)
    expect(dueLabel("2026-12-08", today)).toBe("Due today")
    expect(dueLabel("2026-12-09", today)).toBe("Due tomorrow")
    expect(dueLabel("2026-12-06", today)).toBe("2 days overdue")
  })

  it("writes sample messages without email addresses", () => {
    const first = composeMessage({ kind: "connection", tone: "direct", variant: 0, sender: "Aria", person: "Rohan Iyer", company: "Northline", role: "Frontend engineer" })
    const second = composeMessage({ kind: "connection", tone: "direct", variant: 1, sender: "Aria", person: "Rohan Iyer", company: "Northline", role: "Frontend engineer" })
    expect(first.body).toContain("Rohan")
    expect(first.body).not.toMatch(/@/)
    expect(first.body).not.toBe(second.body)
  })

  it("rejects an empty login", () => {
    const result = loginSchema.safeParse({ email: "", password: "" })
    expect(result.success).toBe(false)
  })

  it("keeps passwords out of the workspace snapshot", () => {
    resetDb()
    registerAccount({ name: "Mina Rao", email: "mina@example.com", password: "s3cret-password" })
    const json = JSON.stringify(workspaceSnapshot())
    expect(json).not.toContain("s3cret-password")
    expect(json).not.toContain("password123")
  })
})

function emptyMatch(overall: number): JobWithMatch["match"] {
  return {
    overall,
    technical: overall,
    experience: overall,
    projects: overall,
    education: overall,
    matchedSkills: [],
    missingSkills: [],
    suggestions: [],
    explanation: "",
  }
}
