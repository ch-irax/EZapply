import { useQuery } from "@tanstack/react-query"
import { useState, type DragEvent } from "react"
import { PageHeader, QueryGate, SampleNotice } from "@/components/common/PageState"
import { Button } from "@/components/ui/button"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { useWorkspaceMutation } from "@/hooks/useWorkspaceMutation"
import { formatWhen } from "@/lib/date"
import { profileCompleteness } from "@/lib/profileScore"
import { queryKeys } from "@/lib/queryClient"
import { profileService, resumeService } from "@/services"
import type { ResumeExtraction } from "@/types/domain"

export function ResumePage() {
  useDocumentTitle("Resume")
  const resumes = useQuery({ queryKey: queryKeys.resumes, queryFn: () => resumeService.list() })
  const profile = useQuery({ queryKey: queryKeys.profile, queryFn: () => profileService.get() })
  const add = useWorkspaceMutation(resumeService.add, "Resume stored.")
  const confirm = useWorkspaceMutation(
    (input: { id: string; extraction: ResumeExtraction }) => resumeService.confirm(input.id, input.extraction, true),
    "Extracted data confirmed and applied to your profile.",
  )
  const [selected, setSelected] = useState<string>("resume_sample")
  const [error, setError] = useState("")
  const [over, setOver] = useState(false)

  function take(file: File | undefined) {
    if (!file) return
    const ext = file.name.split(".").pop()?.toLowerCase()
    if (ext !== "pdf" && ext !== "docx") {
      setError("Use a PDF or DOCX file.")
      return
    }
    if (file.size > 5_000_000) {
      setError("Use a file under 5 MB in this preview.")
      return
    }
    setError("")
    add.mutate(file, {
      onSuccess: (created) => setSelected((created as { id: string }).id),
    })
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setOver(false)
    take(event.dataTransfer.files[0])
  }

  const current = resumes.data?.find((item) => item.id === selected) ?? resumes.data?.[0]
  const score = profile.data ? profileCompleteness(profile.data) : null

  return (
    <div>
      <PageHeader eyebrow="Resume" title="Resume intelligence" description="Upload stores a file name in this session. Extraction on the sample resume was written for the preview." />
      <QueryGate isLoading={resumes.isLoading || profile.isLoading} isError={resumes.isError || profile.isError} error={resumes.error || profile.error} onRetry={() => { void resumes.refetch(); void profile.refetch() }}>
        <SampleNotice>Sample extraction is labelled below. A file you add is not parsed, scored, or sent anywhere.</SampleNotice>
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <div className="space-y-4">
            <div
              onDragOver={(event) => {
                event.preventDefault()
                setOver(true)
              }}
              onDragLeave={() => setOver(false)}
              onDrop={onDrop}
              className={`rounded-xl border border-dashed p-8 text-center ${over ? "border-primary bg-muted" : "border-border bg-card"}`}
            >
              <p className="font-medium">Drop a PDF or DOCX here</p>
              <p className="mt-1 text-sm text-muted-foreground">Or choose a file. Maximum 5 MB. The contents stay on this page.</p>
              <label className="mt-4 inline-block">
                <span className="sr-only">Choose resume file</span>
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="text-sm"
                  onChange={(event) => take(event.target.files?.[0])}
                />
              </label>
              {error ? <p className="mt-3 text-sm text-destructive" role="alert">{error}</p> : null}
              {add.isPending ? <p className="mt-2 text-sm">Storing file name…</p> : null}
            </div>
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="font-medium">Versions</h2>
              <ul className="mt-3 space-y-2">
                {resumes.data?.length === 0 ? <li className="text-sm text-muted-foreground">No resumes yet.</li> : null}
                {resumes.data?.map((item) => (
                  <li key={item.id}>
                    <button type="button" className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${current?.id === item.id ? "border-primary" : "border-border"}`} onClick={() => setSelected(item.id)}>
                      <span className="font-medium">{item.fileName}</span>
                      <span className="mt-1 block text-muted-foreground">
                        {item.format.toUpperCase()} · {item.sizeLabel} · {item.origin === "sample" ? "Sample file" : "Local file"} · {formatWhen(item.addedAt)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="space-y-4">
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="font-medium">Preview</h2>
              {current ? (
                <div className="mt-3 rounded-lg border border-border bg-muted p-4">
                  <p className="font-medium">{current.fileName}</p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {current.origin === "sample"
                      ? "This is the sample document. The outline below is prepared text, not a reading of the file."
                      : "Preview of the file contents is unavailable. This preview does not open or parse the document."}
                  </p>
                </div>
              ) : (
                <p className="mt-3 text-sm text-muted-foreground">Choose a version.</p>
              )}
            </section>
            {current?.extraction ? (
              <section className="rounded-xl border border-border bg-card p-4">
                <h2 className="font-medium">Sample extraction</h2>
                <p className="mt-2 text-sm text-muted-foreground">{current.extraction.notice}</p>
                <h3 className="mt-4 text-sm font-medium">Skills</h3>
                <p className="text-sm">{current.extraction.skills.join(", ")}</p>
                <h3 className="mt-4 text-sm font-medium">Experience</h3>
                <ul className="space-y-2 text-sm">
                  {current.extraction.experience.map((item) => (
                    <li key={item.company}>
                      <span className="font-medium">{item.title}, {item.company}.</span> {item.summary}
                    </li>
                  ))}
                </ul>
                <h3 className="mt-4 text-sm font-medium">Education</h3>
                <ul className="text-sm">
                  {current.extraction.education.map((item) => (
                    <li key={item.school}>{item.credential}, {item.school}</li>
                  ))}
                </ul>
                <h3 className="mt-4 text-sm font-medium">Projects</h3>
                <ul className="text-sm">
                  {current.extraction.projects.map((item) => (
                    <li key={item.name}>
                      <span className="font-medium">{item.name}.</span> {item.summary}
                    </li>
                  ))}
                </ul>
                {current.origin === "backend" && !current.isConfirmed ? (
                  <Button
                    className="mt-4"
                    disabled={confirm.isPending}
                    onClick={() => current.extraction && confirm.mutate({ id: current.id, extraction: current.extraction })}
                  >
                    {confirm.isPending ? "Confirming" : "Confirm & apply to profile"}
                  </Button>
                ) : null}
              </section>
            ) : (
              <section className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
                No extraction is shown for this file. The sample extraction belongs only to the labelled sample resume.
              </section>
            )}
            {score ? (
              <section className="rounded-xl border border-border bg-card p-4">
                <h2 className="font-medium">Resume completeness</h2>
                <p className="mt-1 text-sm text-muted-foreground">Based on career profile fields, not on the uploaded file. {score.percent}% of the checklist is filled.</p>
                <ul className="mt-3 space-y-1 text-sm">
                  {score.items.map((item) => (
                    <li key={item.label}>{item.done ? "Done" : "Missing"} · {item.label}</li>
                  ))}
                </ul>
              </section>
            ) : null}
            <Button variant="secondary" onClick={() => setSelected("resume_sample")}>
              Show sample extraction
            </Button>
          </div>
        </div>
      </QueryGate>
    </div>
  )
}
