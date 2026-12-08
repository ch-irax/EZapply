import type { UserProfile } from "@/types/domain"

export function profileCompleteness(profile: UserProfile) {
  const items = [
    { label: "Name", done: Boolean(profile.firstName.trim() && profile.lastName.trim()) },
    { label: "Headline", done: profile.headline.trim().length > 2 },
    { label: "Summary", done: profile.summary.trim().length >= 40 },
    { label: "Five skills", done: profile.skills.length >= 5 },
    { label: "Experience", done: profile.experience.length > 0 },
    { label: "Education", done: profile.education.length > 0 },
    { label: "A project", done: profile.projects.length > 0 },
    { label: "A certification", done: profile.certifications.length > 0 },
    { label: "GitHub or portfolio", done: Boolean(profile.links.github || profile.links.portfolio) },
    { label: "Target role", done: profile.preferences.roles.length > 0 },
    { label: "Preferred location", done: profile.preferences.locations.length > 0 },
    { label: "Employment type", done: profile.preferences.employmentTypes.length > 0 },
  ]
  const done = items.filter((item) => item.done).length
  return { items, percent: Math.round((done / items.length) * 100) }
}
