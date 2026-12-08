import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { toast } from "sonner"
import { EmptyState, PageHeader, QueryGate, SampleNotice } from "@/components/common/PageState"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Input, Textarea } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { OUTREACH_LABEL } from "@/constants/labels"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { useWorkspaceMutation } from "@/hooks/useWorkspaceMutation"
import { copyText } from "@/lib/clipboard"
import { destinationLabel } from "@/lib/outreach"
import { queryKeys } from "@/lib/queryClient"
import { approvalService } from "@/services"
import type { ApprovalView } from "@/types/domain"

export function ApprovalsPage() {
  useDocumentTitle("Approvals")
  const query = useQuery({ queryKey: queryKeys.approvals, queryFn: () => approvalService.list() })
  const saveBody = useWorkspaceMutation(
    (input: { id: string; body: string; subject: string }) => approvalService.saveBody(input.id, input.body, input.subject),
    "Draft updated",
  )
  const setStatus = useWorkspaceMutation(
    (input: { id: string; status: ApprovalView["status"] }) => approvalService.setStatus(input.id, input.status),
    "Status updated. Nothing was sent.",
  )
  const [editing, setEditing] = useState<string | null>(null)
  const [body, setBody] = useState("")
  const [subject, setSubject] = useState("")
  const [editError, setEditError] = useState("")
  const [opening, setOpening] = useState<ApprovalView | null>(null)

  const groups = {
    pending: query.data?.filter((item) => item.status === "pending") ?? [],
    approved: query.data?.filter((item) => item.status === "approved") ?? [],
    closed: query.data?.filter((item) => item.status === "rejected" || item.status === "completed") ?? [],
  }

  async function openDestination(item: ApprovalView) {
    try {
      const prepared = await approvalService.prepareAction(item.id)
      const subjectText = prepared ? prepared.subject : item.message.subject
      const bodyText = prepared ? prepared.body : item.message.body
      const text = item.channel === "email" ? `Subject: ${subjectText}\n\n${bodyText}` : bodyText
      await copyText(text)
      if (prepared?.destinationUrl) {
        if (prepared.destinationUrl.startsWith("mailto:")) {
          window.open(prepared.destinationUrl)
        } else {
          window.open(prepared.destinationUrl, "_blank", "noopener,noreferrer")
        }
        toast.success(prepared.manualExecutionNotice)
      } else if (item.channel === "email") {
        window.open(`mailto:?subject=${encodeURIComponent(subjectText)}&body=${encodeURIComponent(bodyText)}`)
        toast.success("Copied the draft and opened a mail window. EZapply does not send it.")
      } else {
        window.open("https://www.linkedin.com/", "_blank", "noopener,noreferrer")
        toast.success("Copied the draft and opened LinkedIn. Paste it yourself. EZapply does not send it.")
      }
      setOpening(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not prepare destination.")
    }
  }

  return (
    <div>
      <PageHeader eyebrow="Approval centre" title="Review before anything leaves" description="Approve, reject, copy, or open a destination. Sending and applying stay manual." />
      <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
        <SampleNotice>Recipients are fictional sample profiles. Approving a draft does not contact them.</SampleNotice>
        <Tabs defaultValue="pending">
          <TabsList>
            <TabsTrigger value="pending">Waiting ({groups.pending.length})</TabsTrigger>
            <TabsTrigger value="approved">Approved ({groups.approved.length})</TabsTrigger>
            <TabsTrigger value="closed">Closed ({groups.closed.length})</TabsTrigger>
          </TabsList>
          {(["pending", "approved", "closed"] as const).map((key) => (
            <TabsContent key={key} value={key}>
              {groups[key].length === 0 ? (
                <EmptyState title="Nothing in this list" body="Saved outreach drafts appear here until you approve, reject, or mark them done." />
              ) : (
                <ul className="space-y-3">
                  {groups[key].map((item) => (
                    <li key={item.id} className="rounded-xl border border-border bg-card p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-medium">{OUTREACH_LABEL[item.message.kind]}</h2>
                        <Badge>{item.status}</Badge>
                        <Badge>{destinationLabel(item.channel)}</Badge>
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">
                        To {item.personName} at {item.company}. Role: {item.roleTitle}.
                      </p>
                      {item.message.subject ? <p className="mt-3 text-sm font-medium">{item.message.subject}</p> : null}
                      {editing === item.id ? (
                        <div className="mt-3 space-y-2">
                          {item.channel === "email" ? (
                            <Input value={subject} onChange={(event) => setSubject(event.target.value)} aria-label="Subject" />
                          ) : null}
                          <Textarea value={body} onChange={(event) => setBody(event.target.value)} aria-label="Draft message" />
                          {editError ? <p className="text-sm text-destructive" role="alert">{editError}</p> : null}
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              disabled={saveBody.isPending}
                              onClick={() => {
                                if (body.trim().length < 20) {
                                  setEditError("Write at least a short message.")
                                  return
                                }
                                setEditError("")
                                saveBody.mutate(
                                  { id: item.message.id, body, subject },
                                  { onSuccess: () => setEditing(null) },
                                )
                              }}
                            >
                              {saveBody.isPending ? "Saving" : "Save edit"}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => { setEditing(null); setEditError("") }}>Cancel</Button>
                          </div>
                        </div>
                      ) : (
                        <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-6">{item.message.body}</pre>
                      )}
                      <div className="mt-4 flex flex-wrap gap-2">
                        {item.status === "pending" || item.status === "approved" ? (
                          <Button size="sm" variant="outline" onClick={() => { setEditing(item.id); setBody(item.message.body); setSubject(item.message.subject); setEditError("") }}>
                            Edit
                          </Button>
                        ) : null}
                        {item.status === "pending" ? (
                          <>
                            <Button size="sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: item.id, status: "approved" })}>Approve</Button>
                            <Button size="sm" variant="destructive" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: item.id, status: "rejected" })}>Reject</Button>
                          </>
                        ) : null}
                        <Button size="sm" variant="secondary" onClick={() => { void copyText(item.message.body); toast.success("Message copied") }}>
                          Copy
                        </Button>
                        {item.status === "approved" || item.status === "completed" ? (
                          <Button size="sm" variant="outline" onClick={() => setOpening(item)}>Open destination</Button>
                        ) : null}
                        {item.status === "approved" ? (
                          <Button size="sm" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: item.id, status: "completed" })}>I sent this myself</Button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </TabsContent>
          ))}
        </Tabs>
      </QueryGate>
      <Dialog
        open={Boolean(opening)}
        onOpenChange={(next) => { if (!next) setOpening(null) }}
        title="Open the destination yourself"
        description="EZapply will copy the message and open LinkedIn or your mail app. It will not send the message."
      >
        <div className="flex gap-2">
          <Button onClick={() => opening && void openDestination(opening)}>Copy and open</Button>
          <Button variant="secondary" onClick={() => setOpening(null)}>Cancel</Button>
        </div>
      </Dialog>
    </div>
  )
}
