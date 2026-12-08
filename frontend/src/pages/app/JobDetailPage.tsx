import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "react-router-dom"
import { PageHeader, QueryGate } from "@/components/common/PageState"
import { ScoreBar } from "@/components/jobs/Score"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/input"
import { EMPLOYMENT_LABEL, STAGES, STAGE_LABEL, WORKPLACE_LABEL } from "@/constants/labels"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { useWorkspaceMutation } from "@/hooks/useWorkspaceMutation"
import { formatDate } from "@/lib/date"
import { queryKeys } from "@/lib/queryClient"
import { paths } from "@/routes/paths"
import { jobService } from "@/services"
import type { ApplicationStage } from "@/types/domain"

export function JobDetailPage() {
  const { jobId = "" } = useParams()
  const query = useQuery({ queryKey: [...queryKeys.jobs, jobId], queryFn: () => jobService.get(jobId) })
  const save = useWorkspaceMutation((saved: boolean) => jobService.setSaved(jobId, saved))
  const move = useWorkspaceMutation((stage: ApplicationStage) => jobService.setStage(jobId, stage), "Application status updated")
  useDocumentTitle(query.data ? query.data.title : "Role")

  return (
    <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
      {query.data ? (
        <div>
          <PageHeader
            eyebrow={query.data.company}
            title={query.data.title}
            description={query.data.summary}
            actions={
              <>
                <Button variant="secondary" disabled={save.isPending} onClick={() => save.mutate(!query.data.saved)}>
                  {query.data.saved ? "Unsave" : "Save"}
                </Button>
                <Button asChild>
                  <Link to={paths.match(query.data.id)}>View match</Link>
                </Button>
              </>
            }
          />
          <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
            <section className="space-y-4 rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap gap-2">
                <Badge>{query.data.location}</Badge>
                <Badge>{WORKPLACE_LABEL[query.data.workplace]}</Badge>
                <Badge>{EMPLOYMENT_LABEL[query.data.employmentType]}</Badge>
                <Badge>{query.data.experienceLabel}</Badge>
                <Badge>{query.data.salary ?? "Salary not listed"}</Badge>
                <Badge>Posted {formatDate(query.data.postedAt)}</Badge>
                <Badge>{STAGE_LABEL[query.data.stage]}</Badge>
              </div>
              <div>
                <h2 className="font-medium">Company</h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">{query.data.companyAbout}</p>
              </div>
              <div>
                <h2 className="font-medium">Responsibilities</h2>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {query.data.responsibilities.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h2 className="font-medium">Skills listed on the role</h2>
                <p className="mt-1 text-sm">{query.data.skills.join(", ")}</p>
              </div>
            </section>
            <aside className="space-y-4">
              <section className="rounded-xl border border-border bg-card p-5">
                <h2 className="font-medium">Match snapshot</h2>
                <div className="mt-3 space-y-3">
                  <ScoreBar label="Overall" value={query.data.match.overall} />
                  <ScoreBar label="Technical skills" value={query.data.match.technical} />
                  <ScoreBar label="Experience" value={query.data.match.experience} />
                </div>
              </section>
              <section className="rounded-xl border border-border bg-card p-5">
                <label htmlFor="stage" className="text-sm font-medium">Application status</label>
                <Select
                  id="stage"
                  className="mt-2"
                  value={query.data.stage}
                  onChange={(event) => move.mutate(event.target.value as ApplicationStage)}
                >
                  {STAGES.map((stage) => (
                    <option key={stage.id} value={stage.id}>{stage.label}</option>
                  ))}
                </Select>
                <Button asChild className="mt-4 w-full" variant="outline">
                  <Link to={`${paths.outreach}?kind=application_email&job=${query.data.id}`}>Draft an application email</Link>
                </Button>
              </section>
            </aside>
          </div>
        </div>
      ) : null}
    </QueryGate>
  )
}
