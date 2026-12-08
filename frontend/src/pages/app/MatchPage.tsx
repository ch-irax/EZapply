import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "react-router-dom"
import { PageHeader, QueryGate } from "@/components/common/PageState"
import { ScoreBar, ScoreRing } from "@/components/jobs/Score"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { queryKeys } from "@/lib/queryClient"
import { paths } from "@/routes/paths"
import { jobService } from "@/services"

export function MatchPage() {
  const { jobId = "" } = useParams()
  const query = useQuery({ queryKey: [...queryKeys.jobs, jobId], queryFn: () => jobService.get(jobId) })
  useDocumentTitle(query.data ? `Match · ${query.data.title}` : "Match")

  return (
    <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
      {query.data ? (
        <div>
          <PageHeader
            eyebrow="Job matching"
            title={`${query.data.title} at ${query.data.company}`}
            description="The number is a weighted check of your career profile against this sample role."
            actions={
              <Button asChild variant="secondary">
                <Link to={paths.job(query.data.id)}>Back to role</Link>
              </Button>
            }
          />
          <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
            <section className="flex flex-col items-center rounded-xl border border-border bg-card p-5">
              <ScoreRing value={query.data.match.overall} />
              <p className="mt-2 text-sm text-muted-foreground">Overall match</p>
            </section>
            <section className="space-y-4 rounded-xl border border-border bg-card p-5">
              <ScoreBar label="Technical skills · 50%" value={query.data.match.technical} />
              <ScoreBar label="Experience · 25%" value={query.data.match.experience} />
              <ScoreBar label="Project relevance · 15%" value={query.data.match.projects} />
              <ScoreBar label="Education · 10%" value={query.data.match.education} />
            </section>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-medium">Matching skills</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {query.data.match.matchedSkills.length === 0 ? <p className="text-sm text-muted-foreground">No listed skills overlap.</p> : null}
                {query.data.match.matchedSkills.map((skill) => (
                  <Badge key={skill}>{skill}</Badge>
                ))}
              </div>
            </section>
            <section className="rounded-xl border border-border bg-card p-5">
              <h2 className="font-medium">Missing skills</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {query.data.match.missingSkills.length === 0 ? <p className="text-sm text-muted-foreground">Every listed skill is on the profile.</p> : null}
                {query.data.match.missingSkills.map((skill) => (
                  <Badge key={skill}>{skill}</Badge>
                ))}
              </div>
            </section>
          </div>
          <section className="mt-4 rounded-xl border border-border bg-card p-5">
            <h2 className="font-medium">How to read it</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{query.data.match.explanation}</p>
            <h3 className="mt-4 font-medium">Suggestions</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {query.data.match.suggestions.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}
    </QueryGate>
  )
}
