import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery } from "@tanstack/react-query"
import { useEffect } from "react"
import { useForm } from "react-hook-form"
import { ObjectListEditor, Section, TagEditor } from "@/components/common/editors"
import { PageHeader, QueryGate } from "@/components/common/PageState"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/ui/card"
import { Input, Textarea } from "@/components/ui/input"
import { EMPLOYMENT_LABEL, EMPLOYMENT_TYPES } from "@/constants/labels"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { useWorkspaceMutation } from "@/hooks/useWorkspaceMutation"
import { profileCompleteness } from "@/lib/profileScore"
import { queryKeys } from "@/lib/queryClient"
import { profileSchema, type ProfileValues } from "@/lib/schemas"
import { profileService } from "@/services"
import { useAuth } from "@/state/auth"

const emptyProfile: ProfileValues = {
  firstName: "",
  lastName: "",
  headline: "",
  email: "",
  phone: "",
  location: "",
  summary: "",
  yearsOfExperience: 0,
  skills: [],
  education: [],
  experience: [],
  projects: [],
  certifications: [],
  links: { linkedin: "", github: "", portfolio: "" },
  preferences: { roles: [], locations: [], employmentTypes: [], salaryNote: "" },
}

function messageOf(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined
  if ("message" in error && typeof error.message === "string") return error.message
  for (const value of Object.values(error)) {
    const nested = messageOf(value)
    if (nested) return nested
  }
  return undefined
}

export function ProfilePage() {
  useDocumentTitle("Career profile")
  const { session, signIn } = useAuth()
  const query = useQuery({ queryKey: queryKeys.profile, queryFn: () => profileService.get() })
  const save = useWorkspaceMutation(profileService.update, "Career profile saved in this preview")
  const form = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), defaultValues: emptyProfile })

  useEffect(() => {
    if (query.data) form.reset(query.data)
  }, [query.data, form])

  const values = form.watch()
  const score = profileCompleteness(values)
  const types = form.watch("preferences.employmentTypes")

  return (
    <div>
      <PageHeader eyebrow="Profile" title="Career profile" description="This profile feeds the match score. Saving it updates the preview stored in this tab." />
      <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
        <form
          noValidate
          className="grid gap-6 lg:grid-cols-[16rem_1fr]"
          onSubmit={form.handleSubmit(async (profile) => {
            await save.mutateAsync(profile)
            if (session) signIn({ name: `${profile.firstName} ${profile.lastName}`, email: profile.email })
          })}
        >
          <aside className="h-fit rounded-xl border border-border bg-card p-4 lg:sticky lg:top-20">
            <p className="text-sm text-muted-foreground">Profile completeness</p>
            <p className="font-display text-4xl">{score.percent}%</p>
            <ul className="mt-3 space-y-1 text-sm">
              {score.items.map((item) => (
                <li key={item.label} className={item.done ? "" : "text-muted-foreground"}>
                  {item.done ? "Done" : "Open"} · {item.label}
                </li>
              ))}
            </ul>
          </aside>
          <div className="space-y-4">
            <Section title="Personal details">
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="First name" htmlFor="firstName" error={form.formState.errors.firstName?.message}>
                  <Input id="firstName" {...form.register("firstName")} />
                </Field>
                <Field label="Last name" htmlFor="lastName" error={form.formState.errors.lastName?.message}>
                  <Input id="lastName" {...form.register("lastName")} />
                </Field>
                <Field label="Headline" htmlFor="headline" error={form.formState.errors.headline?.message}>
                  <Input id="headline" {...form.register("headline")} />
                </Field>
                <Field label="Email" htmlFor="profile-email" error={form.formState.errors.email?.message}>
                  <Input id="profile-email" type="email" {...form.register("email")} />
                </Field>
                <Field label="Phone" htmlFor="phone" error={form.formState.errors.phone?.message} hint="Optional. Leave blank if you do not want it in the preview.">
                  <Input id="phone" {...form.register("phone")} />
                </Field>
                <Field label="Location" htmlFor="location" error={form.formState.errors.location?.message}>
                  <Input id="location" {...form.register("location")} />
                </Field>
                <Field label="Years of experience" htmlFor="years" error={form.formState.errors.yearsOfExperience?.message}>
                  <Input id="years" type="number" min={0} {...form.register("yearsOfExperience", { setValueAs: (value) => (value === "" ? 0 : Number(value)) })} />
                </Field>
              </div>
              <Field label="Summary" htmlFor="summary" error={form.formState.errors.summary?.message}>
                <Textarea id="summary" {...form.register("summary")} />
              </Field>
            </Section>
            <Section title="Links">
              <Field label="LinkedIn" htmlFor="linkedin" error={form.formState.errors.links?.linkedin?.message} hint="Optional https URL. The sample profile leaves this blank.">
                <Input id="linkedin" {...form.register("links.linkedin")} />
              </Field>
              <Field label="GitHub" htmlFor="github" error={form.formState.errors.links?.github?.message}>
                <Input id="github" {...form.register("links.github")} />
              </Field>
              <Field label="Portfolio" htmlFor="portfolio" error={form.formState.errors.links?.portfolio?.message}>
                <Input id="portfolio" {...form.register("links.portfolio")} />
              </Field>
            </Section>
            <Section title="Skills">
              <TagEditor label="Skills" values={values.skills} placeholder="Add a skill" onChange={(skills) => form.setValue("skills", skills, { shouldDirty: true, shouldValidate: true })} />
              {messageOf(form.formState.errors.skills) ? <p className="text-sm text-destructive">{messageOf(form.formState.errors.skills)}</p> : null}
            </Section>
            <Section title="Work experience">
              <ObjectListEditor
                items={values.experience}
                addLabel="role"
                blank={() => ({ company: "", title: "", start: "", end: "", summary: "" })}
                onChange={(experience) => form.setValue("experience", experience, { shouldDirty: true, shouldValidate: true })}
                fields={[
                  { key: "title", label: "Title" },
                  { key: "company", label: "Company" },
                  { key: "start", label: "Start" },
                  { key: "end", label: "End" },
                  { key: "summary", label: "Summary", multiline: true },
                ]}
              />
              {messageOf(form.formState.errors.experience) ? <p role="alert" className="text-sm text-destructive">{messageOf(form.formState.errors.experience)}</p> : null}
            </Section>
            <Section title="Education">
              <ObjectListEditor
                items={values.education}
                addLabel="education"
                blank={() => ({ school: "", credential: "", year: "" })}
                onChange={(education) => form.setValue("education", education, { shouldDirty: true, shouldValidate: true })}
                fields={[
                  { key: "school", label: "School" },
                  { key: "credential", label: "Credential" },
                  { key: "year", label: "Year" },
                ]}
              />
              {messageOf(form.formState.errors.education) ? <p role="alert" className="text-sm text-destructive">{messageOf(form.formState.errors.education)}</p> : null}
            </Section>
            <Section title="Projects">
              <ObjectListEditor
                items={values.projects}
                addLabel="project"
                blank={() => ({ name: "", summary: "", url: "" })}
                onChange={(projects) => form.setValue("projects", projects, { shouldDirty: true, shouldValidate: true })}
                fields={[
                  { key: "name", label: "Name" },
                  { key: "url", label: "URL" },
                  { key: "summary", label: "Summary", multiline: true },
                ]}
              />
              {messageOf(form.formState.errors.projects) ? <p role="alert" className="text-sm text-destructive">{messageOf(form.formState.errors.projects)}</p> : null}
            </Section>
            <Section title="Certifications">
              <ObjectListEditor
                items={values.certifications}
                addLabel="certification"
                blank={() => ({ name: "", issuer: "", year: "" })}
                onChange={(certifications) => form.setValue("certifications", certifications, { shouldDirty: true, shouldValidate: true })}
                fields={[
                  { key: "name", label: "Name" },
                  { key: "issuer", label: "Issuer" },
                  { key: "year", label: "Year" },
                ]}
              />
              {messageOf(form.formState.errors.certifications) ? <p role="alert" className="text-sm text-destructive">{messageOf(form.formState.errors.certifications)}</p> : null}
            </Section>
            <Section title="Job preferences">
              <TagEditor label="Target roles" values={values.preferences.roles} placeholder="Add a role" onChange={(roles) => form.setValue("preferences.roles", roles, { shouldDirty: true, shouldValidate: true })} />
              {messageOf(form.formState.errors.preferences?.roles) ? <p role="alert" className="text-sm text-destructive">{messageOf(form.formState.errors.preferences?.roles)}</p> : null}
              <TagEditor label="Preferred locations" values={values.preferences.locations} placeholder="Add a location" onChange={(locations) => form.setValue("preferences.locations", locations, { shouldDirty: true, shouldValidate: true })} />
              {messageOf(form.formState.errors.preferences?.locations) ? <p role="alert" className="text-sm text-destructive">{messageOf(form.formState.errors.preferences?.locations)}</p> : null}
              <fieldset>
                <legend className="text-sm font-medium">Employment type</legend>
                <div className="mt-2 flex flex-wrap gap-3">
                  {EMPLOYMENT_TYPES.map((type) => (
                    <label key={type} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={types.includes(type)}
                        onChange={(event) => {
                          const next = event.target.checked ? [...types, type] : types.filter((item) => item !== type)
                          form.setValue("preferences.employmentTypes", next, { shouldDirty: true, shouldValidate: true })
                        }}
                      />
                      {EMPLOYMENT_LABEL[type]}
                    </label>
                  ))}
                </div>
                {messageOf(form.formState.errors.preferences?.employmentTypes) ? <p role="alert" className="mt-2 text-sm text-destructive">{messageOf(form.formState.errors.preferences?.employmentTypes)}</p> : null}
              </fieldset>
              <Field label="Salary note" htmlFor="salary" error={form.formState.errors.preferences?.salaryNote?.message}>
                <Input id="salary" {...form.register("preferences.salaryNote")} />
              </Field>
            </Section>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? "Saving" : "Save profile"}
            </Button>
          </div>
        </form>
      </QueryGate>
    </div>
  )
}
