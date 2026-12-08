import { useQuery } from "@tanstack/react-query"
import { Link } from "react-router-dom"
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { PageHeader, QueryGate } from "@/components/common/PageState"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { formatWhen } from "@/lib/date"
import { queryKeys } from "@/lib/queryClient"
import { paths } from "@/routes/paths"
import { activityService, analyticsService, followUpService, jobService } from "@/services"
import { useAuth } from "@/state/auth"

export function DashboardPage() {
  useDocumentTitle("Dashboard")
  const { session } = useAuth()
  const jobs = useQuery({ queryKey: queryKeys.jobs, queryFn: () => jobService.list() })
  const followUps = useQuery({ queryKey: queryKeys.followUps, queryFn: () => followUpService.list() })
  const activity = useQuery({ queryKey: queryKeys.activity, queryFn: () => activityService.list() })
  const analytics = useQuery({ queryKey: queryKeys.analytics, queryFn: () => analyticsService.get() })

  const loading = jobs.isLoading || followUps.isLoading || activity.isLoading || analytics.isLoading
  const error = jobs.error || followUps.error || activity.error || analytics.error

  return (
    <div>
      <PageHeader
        eyebrow="Sample workspace"
        title={`Hello, ${session?.name ?? "there"}`}
        description="Roles, people, and drafts below are sample records. Messages are not sent and applications are not submitted."
        actions={
          <>
            <Button asChild>
              <Link to={paths.approvals}>Review drafts</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to={paths.jobs}>Find roles</Link>
            </Button>
          </>
        }
      />
      <QueryGate
        isLoading={loading}
        isError={Boolean(error)}
        error={error}
        onRetry={() => {
          void jobs.refetch()
          void followUps.refetch()
          void activity.refetch()
          void analytics.refetch()
        }}
      >
        {jobs.data && followUps.data && activity.data && analytics.data ? (
          <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Roles" value={jobs.data.length} />
              <Stat label="Saved" value={jobs.data.filter((job) => job.saved).length} />
              <Stat label="Follow-ups due" value={followUps.data.filter((item) => item.status !== "completed").length} />
              <Stat label="Drafts" value={analytics.data.drafts} />
            </div>
            <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
              <section className="rounded-xl border border-border bg-card p-4">
                <h2 className="font-medium">Applications by stage</h2>
                {analytics.data.byStage.every((item) => item.count === 0) ? (
                  <p className="mt-3 text-sm text-muted-foreground">No applications tracked yet.</p>
                ) : (
                  <div className="mt-3 h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.data.byStage.filter((item) => item.count > 0)}>
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={70} />
                        <YAxis allowDecimals={false} width={28} />
                        <Tooltip />
                        <Bar dataKey="count" fill="var(--primary)" radius={4} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
              <section className="rounded-xl border border-border bg-card p-4">
                <h2 className="font-medium">Recent activity</h2>
                {activity.data.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No activity yet.</p> : null}
                <ul className="mt-3 space-y-3">
                  {activity.data.slice(0, 6).map((item) => (
                    <li key={item.id} className="text-sm">
                      <p>{item.text}</p>
                      <p className="text-muted-foreground">{formatWhen(item.at)}</p>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-medium">Relevant roles</h2>
                  <Link to={paths.jobs} className="text-sm underline">
                    All roles
                  </Link>
                </div>
                <ul className="mt-3 space-y-3">
                  {jobs.data
                    .filter((job) => job.match.overall >= 70 && job.stage !== "rejected")
                    .slice(0, 4)
                    .map((job) => (
                      <li key={job.id} className="flex items-center justify-between gap-3 text-sm">
                        <Link to={paths.job(job.id)} className="font-medium underline">
                          {job.title} · {job.company}
                        </Link>
                        <Badge>{job.match.overall}</Badge>
                      </li>
                    ))}
                </ul>
              </section>
              <section className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-medium">Upcoming follow-ups</h2>
                  <Link to={paths.followUps} className="text-sm underline">
                    Manage
                  </Link>
                </div>
                {followUps.data.filter((item) => item.status !== "completed").length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">No open follow-ups.</p>
                ) : (
                  <ul className="mt-3 space-y-3 text-sm">
                    {followUps.data
                      .filter((item) => item.status !== "completed")
                      .slice(0, 4)
                      .map((item) => (
                        <li key={item.id}>
                          <p className="font-medium">
                            {item.contactName} · {item.company}
                          </p>
                          <p className="text-muted-foreground">{item.status === "overdue" ? "Overdue" : "Upcoming"} · {item.dueOn}</p>
                        </li>
                      ))}
                  </ul>
                )}
              </section>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link to={paths.outreach}>New outreach draft</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to={paths.applications}>Open tracker</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to={paths.people}>Browse people</Link>
              </Button>
            </div>
          </div>
        ) : null}
      </QueryGate>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-4xl tabular-nums">{value}</p>
    </article>
  )
}
