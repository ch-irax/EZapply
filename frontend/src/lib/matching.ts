import type { Job, MatchBreakdown, UserProfile } from "@/types/domain"

function clampScore(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)))
}

export function buildMatch(profile: UserProfile, job: Job): MatchBreakdown {
  const known = new Set(profile.skills.map((skill) => skill.toLowerCase()))
  const matchedSkills = job.skills.filter((skill) => known.has(skill.toLowerCase()))
  const missingSkills = job.skills.filter((skill) => !known.has(skill.toLowerCase()))
  const technical = job.skills.length === 0 ? 0 : clampScore((matchedSkills.length / job.skills.length) * 100)

  const years = profile.yearsOfExperience
  const required = job.yearsRequired
  const experience = required <= 0 ? 100 : years >= required ? 100 : clampScore(Math.max(35, (years / required) * 100))

  const projectText = profile.projects.map((project) => `${project.name} ${project.summary}`).join(" ").toLowerCase()
  const projectHits = job.skills.filter((skill) => projectText.includes(skill.toLowerCase())).length
  const projects = profile.projects.length === 0 ? 30 : job.skills.length === 0 ? 50 : clampScore((projectHits / job.skills.length) * 100)

  const education = profile.education.length > 0 ? 90 : 40
  const overall = clampScore(technical * 0.5 + experience * 0.25 + projects * 0.15 + education * 0.1)

  const suggestions = missingSkills.slice(0, 3).map((skill) => `Add ${skill} to a project or role if you have used it.`)
  if (experience < 80) {
    suggestions.push(
      `This role asks for about ${required} years. Your profile lists ${years}. Treat the score as a stretch, or add work that shows the gap is covered.`,
    )
  }
  if (suggestions.length === 0) {
    suggestions.push("Read the role carefully before you rely on the overlap. The score only checks the fields in this preview.")
  }

  const explanation = `This score is a weighted check of the career profile, not an AI judgement. Technical skills are half of the score (${technical}). Experience is a quarter (${experience}). Projects are 15% (${projects}). Education is a light 10% check (${education}): a listed credential scores 90 and an empty section scores 40.`

  return { overall, technical, experience, projects, education, matchedSkills, missingSkills, suggestions, explanation }
}
