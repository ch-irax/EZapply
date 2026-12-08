import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { Link } from "react-router-dom"
import { EmptyState, PageHeader, QueryGate } from "@/components/common/PageState"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Field } from "@/components/ui/card"
import { Input, Textarea } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { useWorkspaceMutation } from "@/hooks/useWorkspaceMutation"
import { copyText } from "@/lib/clipboard"
import { dueLabel } from "@/lib/date"
import { queryKeys } from "@/lib/queryClient"
import { followUpSchema, type FollowUpValues } from "@/lib/schemas"
import { paths } from "@/routes/paths"
import { followUpService } from "@/services"
import { toast } from "sonner"

export function FollowUpsPage() {
  useDocumentTitle("Follow-ups")
  const query = useQuery({ queryKey: queryKeys.followUps, queryFn: () => followUpService.list() })
  const complete = useWorkspaceMutation((input: { id: string; completed: boolean }) => followUpService.complete(input.id, input.completed))
  const snooze = useWorkspaceMutation((id: string) => followUpService.snooze(id), "Follow-up moved 3 days from today")
  const create = useWorkspaceMutation(followUpService.create, "Follow-up added in this preview")
  const [open, setOpen] = useState(false)
  const form = useForm<FollowUpValues>({ resolver: zodResolver(followUpSchema), defaultValues: { company: "", contactName: "", dueOn: "", note: "" } })

  const groups = {
    upcoming: query.data?.filter((item) => item.status === "upcoming") ?? [],
    overdue: query.data?.filter((item) => item.status === "overdue") ?? [],
    completed: query.data?.filter((item) => item.status === "completed") ?? [],
  }

  return (
    <div>
      <PageHeader
        eyebrow="Follow-ups"
        title="Follow-up manager"
        description="Dates, companies, and suggested notes for the sample search. Marking one done does not send a message."
        actions={
          <Button onClick={() => setOpen(true)}>Add follow-up</Button>
        }
      />
      <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
        <Tabs defaultValue="upcoming">
          <TabsList>
            <TabsTrigger value="upcoming">Upcoming ({groups.upcoming.length})</TabsTrigger>
            <TabsTrigger value="overdue">Overdue ({groups.overdue.length})</TabsTrigger>
            <TabsTrigger value="completed">Completed ({groups.completed.length})</TabsTrigger>
          </TabsList>
          {(["upcoming", "overdue", "completed"] as const).map((key) => (
            <TabsContent key={key} value={key}>
              {groups[key].length === 0 ? (
                <EmptyState title={`No ${key} follow-ups`} body="Add one, or move an existing date, and it will show in the matching list." />
              ) : (
                <ul className="space-y-3">
                  {groups[key].map((item) => (
                    <li key={item.id} className="rounded-xl border border-border bg-card p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="font-medium">{item.contactName}</h2>
                          <p className="text-sm text-muted-foreground">{item.company} · {dueLabel(item.dueOn)} · {item.dueOn}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {item.status !== "completed" ? (
                            <>
                              <Button size="sm" onClick={() => complete.mutate({ id: item.id, completed: true })}>Mark done</Button>
                              <Button size="sm" variant="secondary" onClick={() => snooze.mutate(item.id)}>Snooze 3 days</Button>
                            </>
                          ) : (
                            <Button size="sm" variant="secondary" onClick={() => complete.mutate({ id: item.id, completed: false })}>Mark not done</Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => { void copyText(item.suggestedMessage); toast.success("Suggested message copied") }}>
                            Copy suggestion
                          </Button>
                          {item.personId ? (
                            <Button asChild size="sm" variant="outline">
                              <Link to={`${paths.outreach}?person=${item.personId}${item.jobId ? `&job=${item.jobId}` : ""}`}>Open outreach</Link>
                            </Button>
                          ) : null}
                        </div>
                      </div>
                      {item.note ? <p className="mt-3 text-sm">{item.note}</p> : null}
                      <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.suggestedMessage}</p>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </QueryGate>
      <Dialog open={open} onOpenChange={setOpen} title="Add follow-up" description="Stored in this preview only. No reminder is sent.">
        <form
          className="space-y-3"
          noValidate
          onSubmit={form.handleSubmit(async (values) => {
            await create.mutateAsync(values)
            form.reset()
            setOpen(false)
          })}
        >
          <Field label="Company" htmlFor="fu-company" error={form.formState.errors.company?.message}>
            <Input id="fu-company" {...form.register("company")} />
          </Field>
          <Field label="Contact" htmlFor="fu-contact" error={form.formState.errors.contactName?.message}>
            <Input id="fu-contact" {...form.register("contactName")} />
          </Field>
          <Field label="Follow-up date" htmlFor="fu-date" error={form.formState.errors.dueOn?.message}>
            <Input id="fu-date" type="date" {...form.register("dueOn")} />
          </Field>
          <Field label="Note" htmlFor="fu-note" error={form.formState.errors.note?.message}>
            <Textarea id="fu-note" {...form.register("note")} />
          </Field>
          <Button type="submit" disabled={create.isPending}>{create.isPending ? "Saving" : "Save follow-up"}</Button>
        </form>
      </Dialog>
    </div>
  )
}
