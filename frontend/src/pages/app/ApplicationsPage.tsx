import { useQuery } from "@tanstack/react-query"
import { useState, type DragEvent } from "react"
import { Link } from "react-router-dom"
import { EmptyState, PageHeader, QueryGate } from "@/components/common/PageState"
import { Button } from "@/components/ui/button"
import { Select } from "@/components/ui/input"
import { STAGES } from "@/constants/labels"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { useWorkspaceMutation } from "@/hooks/useWorkspaceMutation"
import { queryKeys } from "@/lib/queryClient"
import { paths } from "@/routes/paths"
import { applicationService } from "@/services"
import type { ApplicationStage } from "@/types/domain"

export function ApplicationsPage() {
  useDocumentTitle("Applications")
  const query = useQuery({ queryKey: queryKeys.jobs, queryFn: () => applicationService.board() })
  const move = useWorkspaceMutation(
    (input: { id: string; stage: ApplicationStage }) => applicationService.move(input.id, input.stage),
    "Moved in this preview",
  )
  const [over, setOver] = useState<ApplicationStage | null>(null)

  function onDrop(event: DragEvent, stage: ApplicationStage) {
    event.preventDefault()
    setOver(null)
    const id = event.dataTransfer.getData("text/plain")
    if (id) move.mutate({ id, stage })
  }

  return (
    <div>
      <PageHeader eyebrow="Tracker" title="Applications" description="Drag a card by its handle, or use the stage menu. These records are the sample roles." />
      <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
        {query.data && query.data.length === 0 ? <EmptyState title="No applications" body="Roles you discover will show up in Discovered." /> : null}
        <div className="flex gap-3 overflow-x-auto pb-3">
          {STAGES.map((stage) => {
            const cards = query.data?.filter((job) => job.stage === stage.id) ?? []
            return (
              <section
                key={stage.id}
                className={`w-64 shrink-0 rounded-xl border bg-muted/60 p-2 ${over === stage.id ? "border-primary" : "border-border"}`}
                onDragOver={(event) => {
                  event.preventDefault()
                  setOver(stage.id)
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null)
                }}
                onDrop={(event) => onDrop(event, stage.id)}
              >
                <h2 className="px-1 text-sm font-medium">{stage.label}</h2>
                <p className="px-1 text-xs text-muted-foreground">{cards.length}</p>
                <ul className="mt-2 space-y-2">
                  {cards.length === 0 ? <li className="px-1 py-6 text-center text-xs text-muted-foreground">Nothing here</li> : null}
                  {cards.map((job) => (
                    <li key={job.id} className="rounded-lg border border-border bg-card p-3">
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          draggable
                          aria-label={`Drag ${job.title}`}
                          className="cursor-grab text-muted-foreground"
                          onDragStart={(event) => event.dataTransfer.setData("text/plain", job.id)}
                        >
                          ::
                        </button>
                        <div className="min-w-0">
                          <Link to={paths.job(job.id)} className="text-sm font-medium underline">{job.title}</Link>
                          <p className="text-xs text-muted-foreground">{job.company}</p>
                        </div>
                      </div>
                      <label className="mt-2 block text-xs text-muted-foreground">
                        Move to
                        <Select className="mt-1 h-8" aria-label={`Move ${job.title}`} disabled={move.isPending} value={job.stage} onChange={(event) => move.mutate({ id: job.id, stage: event.target.value as ApplicationStage })}>
                          {STAGES.map((option) => (
                            <option key={option.id} value={option.id}>{option.label}</option>
                          ))}
                        </Select>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
        <Button asChild variant="secondary" className="mt-4">
          <Link to={paths.jobs}>Add from job discovery</Link>
        </Button>
      </QueryGate>
    </div>
  )
}
