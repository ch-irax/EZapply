import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { PageHeader, QueryGate, SampleNotice } from "@/components/common/PageState"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { queryKeys } from "@/lib/queryClient"
import { analyticsService } from "@/services"

export function AnalyticsPage() {
  useDocumentTitle("Analytics")
  const query = useQuery({ queryKey: queryKeys.analytics, queryFn: () => analyticsService.get() })

  return (
    <div>
      <PageHeader eyebrow="Analytics" title="How the sample search is moving" description="Stage counts, follow-ups, and match bands come from the roles in this preview. The trend charts are invented." />
      <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
        {query.data ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Saved roles" value={String(query.data.saved)} />
              <Stat label="Approval rate" value={`${query.data.approvalRate}%`} hint="Approved or marked sent, out of drafts in this preview." />
              <Stat label="Follow-ups overdue" value={String(query.data.followUps.overdue)} />
              <Stat label="Follow-ups done" value={String(query.data.followUps.completed)} />
            </div>
            <Chart title="Applications by stage" caption="Counted from the sample board.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={query.data.byStage}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} angle={-25} textAnchor="end" height={70} />
                  <YAxis allowDecimals={false} width={28} />
                  <Tooltip />
                  <Bar dataKey="count" fill="var(--primary)" radius={4} />
                </BarChart>
              </ResponsiveContainer>
              <ul className="sr-only">
                {query.data.byStage.map((item) => (
                  <li key={item.stage}>{item.label}: {item.count}</li>
                ))}
              </ul>
            </Chart>
            <div className="grid gap-4 lg:grid-cols-2">
              <Chart title="Match distribution" caption="Bands from the current profile and sample roles.">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={query.data.matchBands}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="band" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} width={28} />
                    <Tooltip />
                    <Bar dataKey="count" fill="var(--primary)" radius={4} />
                  </BarChart>
                </ResponsiveContainer>
              </Chart>
              <Chart title="Follow-up performance" caption="Open, late, and completed follow-ups in this preview.">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[
                    { name: "Upcoming", count: query.data.followUps.upcoming },
                    { name: "Overdue", count: query.data.followUps.overdue },
                    { name: "Completed", count: query.data.followUps.completed },
                  ]}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} width={28} />
                    <Tooltip />
                    <Bar dataKey="count" fill="var(--primary)" radius={4} />
                  </BarChart>
                </ResponsiveContainer>
              </Chart>
            </div>
            <SampleNotice>{query.data.illustrative.note}</SampleNotice>
            <div className="grid gap-4 lg:grid-cols-2">
              <Chart title="Job discovery" caption="Illustrative monthly volume.">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={query.data.illustrative.discovery}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="month" />
                    <YAxis allowDecimals={false} width={28} />
                    <Tooltip />
                    <Line type="monotone" dataKey="jobs" stroke="var(--primary)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </Chart>
              <Chart title="Response rate" caption="Illustrative. Not measured from a mailbox.">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={query.data.illustrative.responseRate}>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="month" />
                    <YAxis unit="%" width={36} />
                    <Tooltip />
                    <Line type="monotone" dataKey="rate" stroke="var(--primary)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </Chart>
            </div>
            <Chart title="Outreach activity" caption="Illustrative drafts and approvals by week.">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={query.data.illustrative.outreach}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="week" />
                  <YAxis allowDecimals={false} width={28} />
                  <Tooltip />
                  <Bar dataKey="drafts" fill="var(--muted-foreground)" radius={4} />
                  <Bar dataKey="approved" fill="var(--primary)" radius={4} />
                </BarChart>
              </ResponsiveContainer>
            </Chart>
          </div>
        ) : null}
      </QueryGate>
    </div>
  )
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <article className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-4xl">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </article>
  )
}

function Chart({ title, caption, children }: { title: string; caption: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-medium">{title}</h2>
      <p className="text-sm text-muted-foreground">{caption}</p>
      <div className="mt-3 h-64">{children}</div>
    </section>
  )
}
