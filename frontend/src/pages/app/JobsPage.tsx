import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { EmptyState, PageHeader, QueryGate } from "@/components/common/PageState"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input, Select } from "@/components/ui/input"
import { EMPLOYMENT_LABEL, STAGE_LABEL, WORKPLACE_LABEL } from "@/constants/labels"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { useWorkspaceMutation } from "@/hooks/useWorkspaceMutation"
import { formatDate } from "@/lib/date"
import { filterJobs } from "@/lib/jobs"
import { queryKeys } from "@/lib/queryClient"
import { paths } from "@/routes/paths"
import { jobService } from "@/services"
import type { EmploymentType, JobFilters, Workplace } from "@/types/domain"

export function JobsPage() {
  useDocumentTitle("Jobs")
  const [params, setSearchParams] = useSearchParams()
  const query = useQuery({ queryKey: queryKeys.jobs, queryFn: () => jobService.list() })
  const save = useWorkspaceMutation((input: { id: string; saved: boolean }) => jobService.setSaved(input.id, input.saved))
  const [filters, setFilters] = useState<JobFilters>({
    query: params.get("q") ?? "",
    workplace: "any",
    employmentType: "any",
    location: "any",
    savedOnly: false,
    minMatch: 0,
    sort: "match",
  })

  useEffect(() => {
    setFilters((current) => ({ ...current, query: params.get("q") ?? "" }))
  }, [params])

  const locations = [...new Set(query.data?.map((job) => job.location) ?? [])]
  const visible = query.data ? filterJobs(query.data, filters) : []

  return (
    <div>
      <PageHeader eyebrow="Discovery" title="Jobs" description="Sample roles scored against the career profile. Saving a role and changing its stage stay in this preview." />
      <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
        <div className="mb-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <Input aria-label="Search roles" value={filters.query} placeholder="Search title, company, skill" onChange={(event) => setFilters({ ...filters, query: event.target.value })} />
          <Select aria-label="Workplace" value={filters.workplace} onChange={(event) => setFilters({ ...filters, workplace: event.target.value as Workplace | "any" })}>
            <option value="any">Any workplace</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">On-site</option>
          </Select>
          <Select aria-label="Employment type" value={filters.employmentType} onChange={(event) => setFilters({ ...filters, employmentType: event.target.value as EmploymentType | "any" })}>
            <option value="any">Any type</option>
            {Object.entries(EMPLOYMENT_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </Select>
          <Select aria-label="Location" value={filters.location} onChange={(event) => setFilters({ ...filters, location: event.target.value })}>
            <option value="any">Any location</option>
            {locations.map((location) => (
              <option key={location} value={location}>{location}</option>
            ))}
          </Select>
          <label className="flex items-center gap-2 text-sm">
            Minimum match
            <input type="range" min={0} max={100} value={filters.minMatch} aria-valuetext={`${filters.minMatch}`} onChange={(event) => setFilters({ ...filters, minMatch: Number(event.target.value) })} />
            <span className="tabular-nums">{filters.minMatch}</span>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={filters.savedOnly} onChange={(event) => setFilters({ ...filters, savedOnly: event.target.checked })} />
            Saved only
          </label>
          <Select aria-label="Sort" value={filters.sort} onChange={(event) => setFilters({ ...filters, sort: event.target.value as JobFilters["sort"] })}>
            <option value="match">Highest match</option>
            <option value="newest">Newest</option>
          </Select>
          <Button
            variant="secondary"
            onClick={() => {
              setFilters({ query: "", workplace: "any", employmentType: "any", location: "any", savedOnly: false, minMatch: 0, sort: "match" })
              if (params.has("q")) setSearchParams({}, { replace: true })
            }}
          >
            Clear filters
          </Button>
        </div>
        {visible.length === 0 ? (
          <EmptyState title="No roles match" body="Clear a filter or lower the match minimum. The sample set is small on purpose." />
        ) : (
          <ul className="grid gap-3">
            {visible.map((job) => (
              <li key={job.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-medium">
                      <Link to={paths.job(job.id)} className="underline">{job.title}</Link>
                    </h2>
                    <p className="text-sm text-muted-foreground">{job.company} · {job.location} · {WORKPLACE_LABEL[job.workplace]} · {EMPLOYMENT_LABEL[job.employmentType]}</p>
                  </div>
                  <p className="font-display text-3xl tabular-nums">{job.match.overall}</p>
                </div>
                <p className="mt-3 text-sm leading-6">{job.summary}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge>{STAGE_LABEL[job.stage]}</Badge>
                  <Badge>{job.salary ?? "Salary not listed"}</Badge>
                  <Badge>{job.experienceLabel}</Badge>
                  <Badge>Posted {formatDate(job.postedAt)}</Badge>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button variant="secondary" disabled={save.isPending} onClick={() => save.mutate({ id: job.id, saved: !job.saved })}>
                    {job.saved ? "Unsave" : "Save"}
                  </Button>
                  <Button asChild variant="outline">
                    <Link to={paths.match(job.id)}>Match details</Link>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </QueryGate>
    </div>
  )
}
