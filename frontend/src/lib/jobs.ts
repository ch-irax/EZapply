import type { JobFilters, JobWithMatch } from "@/types/domain"

export function filterJobs(jobs: JobWithMatch[], filters: JobFilters) {
  const query = filters.query.trim().toLowerCase()
  const next = jobs.filter((job) => {
    if (filters.workplace !== "any" && job.workplace !== filters.workplace) return false
    if (filters.employmentType !== "any" && job.employmentType !== filters.employmentType) return false
    if (filters.location !== "any" && job.location !== filters.location) return false
    if (filters.savedOnly && !job.saved) return false
    if (job.match.overall < filters.minMatch) return false
    if (!query) return true
    const haystack = [job.title, job.company, job.location, job.summary, ...job.skills].join(" ").toLowerCase()
    return haystack.includes(query)
  })
  next.sort((a, b) => {
    if (filters.sort === "newest") return b.postedAt.localeCompare(a.postedAt)
    return b.match.overall - a.match.overall || b.postedAt.localeCompare(a.postedAt)
  })
  return next
}
