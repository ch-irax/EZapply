import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { EmptyState, PageHeader, QueryGate, SampleNotice } from "@/components/common/PageState"
import { Button } from "@/components/ui/button"
import { Input, Select, Textarea } from "@/components/ui/input"
import { OUTREACH_KINDS, OUTREACH_LABEL, TONE_LABEL, TONES } from "@/constants/labels"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { useWorkspaceMutation } from "@/hooks/useWorkspaceMutation"
import { formatWhen } from "@/lib/date"
import { composeMessage } from "@/lib/messages"
import { destinationLabel } from "@/lib/outreach"
import { queryKeys } from "@/lib/queryClient"
import { copyText } from "@/lib/clipboard"
import { jobService, outreachService, peopleService } from "@/services"
import { useAuth } from "@/state/auth"
import type { OutreachKind, Tone } from "@/types/domain"

export function OutreachPage() {
  useDocumentTitle("Outreach")
  const { session } = useAuth()
  const [params] = useSearchParams()
  const people = useQuery({ queryKey: queryKeys.people, queryFn: () => peopleService.list() })
  const jobs = useQuery({ queryKey: queryKeys.jobs, queryFn: () => jobService.list() })
  const history = useQuery({ queryKey: queryKeys.messages, queryFn: () => outreachService.list() })
  const save = useWorkspaceMutation(outreachService.save, "Draft saved. Review it in Approval centre before you copy it.")
  const paramKind = params.get("kind")
  const initialKind: OutreachKind = OUTREACH_KINDS.includes(paramKind as OutreachKind) ? (paramKind as OutreachKind) : "connection"
  const [kind, setKind] = useState<OutreachKind>(initialKind)
  const [tone, setTone] = useState<Tone>("direct")
  const [personId, setPersonId] = useState(params.get("person") ?? "")
  const [jobId, setJobId] = useState(params.get("job") ?? "")
  const [variant, setVariant] = useState(0)
  const [subject, setSubject] = useState("")
  const [body, setBody] = useState("")
  const [draftId, setDraftId] = useState<string | undefined>()
  const [dirty, setDirty] = useState(false)
  const [formError, setFormError] = useState("")

  useEffect(() => {
    const nextKind = params.get("kind")
    const nextPerson = params.get("person")
    const nextJob = params.get("job")
    if (nextKind && OUTREACH_KINDS.includes(nextKind as OutreachKind)) {
      setKind(nextKind as OutreachKind)
      setDirty(false)
    }
    if (nextPerson !== null) {
      setPersonId(nextPerson)
      setDirty(false)
    }
    if (nextJob !== null) {
      setJobId(nextJob)
      setDirty(false)
    }
  }, [params])

  useEffect(() => {
    if (dirty || !people.data || !jobs.data) return
    const person = people.data.find((item) => item.id === personId)
    const job = jobs.data.find((item) => item.id === jobId)
    const next = composeMessage({
      kind,
      tone,
      variant,
      sender: session?.name ?? "Aria Sen",
      person: person?.name ?? "there",
      company: person?.company ?? job?.company ?? "the team",
      role: job?.title ?? "the open role",
    })
    setSubject(next.subject)
    setBody(next.body)
  }, [dirty, people.data, jobs.data, personId, jobId, kind, tone, variant, session?.name])

  const channel = kind === "application_email" || kind === "follow_up" || kind === "thank_you" ? "email" : "linkedin"

  function regenerate() {
    setDirty(false)
    setVariant((value) => value + 1)
    toast.success("Replaced the editor with another sample message")
  }

  return (
    <div>
      <PageHeader eyebrow="Studio" title="Outreach" description="Sample messages you can edit. Saving a draft does not send it." />
      <QueryGate
        isLoading={people.isLoading || jobs.isLoading || history.isLoading}
        isError={people.isError || jobs.isError || history.isError}
        error={people.error || jobs.error || history.error}
        onRetry={() => {
          void people.refetch()
          void jobs.refetch()
          void history.refetch()
        }}
      >
        <SampleNotice>These messages are templates. They were not written by an AI model. Nothing leaves this page until you copy it yourself.</SampleNotice>
        <div className="grid gap-4 lg:grid-cols-[1fr_0.8fr]">
          <section className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-sm">
                Message type
                <Select className="mt-1" value={kind} onChange={(event) => { setKind(event.target.value as OutreachKind); setDirty(false) }}>
                  {OUTREACH_KINDS.map((item) => (
                    <option key={item} value={item}>{OUTREACH_LABEL[item]}</option>
                  ))}
                </Select>
              </label>
              <label className="text-sm">
                Tone
                <Select className="mt-1" value={tone} onChange={(event) => { setTone(event.target.value as Tone); setDirty(false) }}>
                  {TONES.map((item) => (
                    <option key={item} value={item}>{TONE_LABEL[item]}</option>
                  ))}
                </Select>
              </label>
              <label className="text-sm">
                Recipient
                <Select className="mt-1" value={personId} onChange={(event) => { setPersonId(event.target.value); setDirty(false) }}>
                  <option value="">Select a sample person</option>
                  {people.data?.map((person) => (
                    <option key={person.id} value={person.id}>{person.name} · {person.company}</option>
                  ))}
                </Select>
              </label>
              <label className="text-sm">
                Role
                <Select className="mt-1" value={jobId} onChange={(event) => { setJobId(event.target.value); setDirty(false) }}>
                  <option value="">No role</option>
                  {jobs.data?.map((job) => (
                    <option key={job.id} value={job.id}>{job.title} · {job.company}</option>
                  ))}
                </Select>
              </label>
            </div>
            {channel === "email" ? (
              <label className="block text-sm">
                Subject
                <Input className="mt-1" value={subject} onChange={(event) => { setSubject(event.target.value); setDirty(true) }} />
              </label>
            ) : null}
            <label className="block text-sm">
              Message
              <Textarea className="mt-1 min-h-56" value={body} onChange={(event) => { setBody(event.target.value); setDirty(true) }} />
            </label>
            {formError ? <p className="text-sm text-destructive" role="alert">{formError}</p> : null}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="secondary" onClick={regenerate}>Regenerate sample</Button>
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  await copyText(channel === "email" ? `Subject: ${subject}\n\n${body}` : body)
                  toast.success("Copied. Paste it yourself if you choose to send it.")
                }}
              >
                Copy
              </Button>
              <Button
                type="button"
                disabled={save.isPending}
                onClick={() => {
                  if (!personId) return setFormError("Choose a recipient.")
                  if (kind === "application_email" && !jobId) return setFormError("Choose a role for an application email.")
                  if (body.trim().length < 20) return setFormError("Write at least a short message.")
                  setFormError("")
                  save.mutate(
                    { id: draftId, kind, tone, personId, jobId: jobId || null, subject, body, variant },
                    { onSuccess: (saved) => setDraftId((saved as { id: string }).id) },
                  )
                }}
              >
                {save.isPending ? "Saving" : "Save draft"}
              </Button>
              {draftId ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setDraftId(undefined)
                    setDirty(false)
                    setFormError("")
                  }}
                >
                  New draft
                </Button>
              ) : null}
            </div>
          </section>
          <aside className="space-y-4">
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="font-medium">Preview · {destinationLabel(channel)}</h2>
              {subject ? <p className="mt-3 text-sm font-medium">{subject}</p> : null}
              <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-6">{body || "The message will appear here."}</pre>
            </section>
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="font-medium">Message history</h2>
              {history.data?.length === 0 ? <EmptyState title="No drafts yet" body="Save a message to keep it in this preview." /> : null}
              <ul className="mt-3 space-y-2">
                {history.data?.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="w-full rounded-lg border border-border px-3 py-2 text-left text-sm"
                      onClick={() => {
                        setDraftId(item.id)
                        setKind(item.kind)
                        setTone(item.tone)
                        setPersonId(item.personId ?? "")
                        setJobId(item.jobId ?? "")
                        setVariant(item.variant)
                        setSubject(item.subject)
                        setBody(item.body)
                        setDirty(true)
                        setFormError("")
                      }}
                    >
                      <span className="font-medium">{OUTREACH_LABEL[item.kind]}</span>
                      <span className="mt-1 block text-muted-foreground">{formatWhen(item.createdAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        </div>
      </QueryGate>
    </div>
  )
}
