import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { Link, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { PageHeader, QueryGate, SampleNotice } from "@/components/common/PageState"
import { Button } from "@/components/ui/button"
import { Dialog } from "@/components/ui/dialog"
import { Field } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { API_BASE_URL } from "@/lib/api"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { useWorkspaceMutation } from "@/hooks/useWorkspaceMutation"
import { queryKeys } from "@/lib/queryClient"
import { deleteAccountSchema } from "@/lib/schemas"
import { paths } from "@/routes/paths"
import { profileService, settingsService } from "@/services"
import { useAuth } from "@/state/auth"
import { useTheme } from "@/state/theme"
import type { ThemeChoice, UserSettings } from "@/types/domain"

export function SettingsPage() {
  useDocumentTitle("Settings")
  const navigate = useNavigate()
  const { session, signOut } = useAuth()
  const { theme, setTheme } = useTheme()
  const settings = useQuery({ queryKey: queryKeys.settings, queryFn: () => settingsService.get() })
  const profile = useQuery({ queryKey: queryKeys.profile, queryFn: () => profileService.get() })
  const save = useWorkspaceMutation(settingsService.update, "Settings saved in this preview")
  const remove = useWorkspaceMutation(settingsService.deleteAccount)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const form = useForm<{ confirm: string }>({ resolver: zodResolver(deleteAccountSchema), defaultValues: { confirm: "" } })

  function patch(next: UserSettings) {
    save.mutate(next)
  }

  async function exportProfile() {
    const data = profile.data ?? (await profileService.get())
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "ezapply-profile.json"
    link.click()
    URL.revokeObjectURL(url)
    toast.success("Downloaded the career profile from this preview")
  }

  return (
    <div>
      <PageHeader eyebrow="Settings" title="Account and preferences" description="Appearance is saved in this browser. Other switches stay in the preview session." />
      <QueryGate isLoading={settings.isLoading || profile.isLoading} isError={settings.isError || profile.isError} error={settings.error || profile.error} onRetry={() => { void settings.refetch(); void profile.refetch() }}>
        {settings.data && profile.data ? (
          <Tabs defaultValue="account">
            <TabsList>
              <TabsTrigger value="account">Account</TabsTrigger>
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="appearance">Appearance</TabsTrigger>
              <TabsTrigger value="notifications">Notifications</TabsTrigger>
              <TabsTrigger value="privacy">Privacy</TabsTrigger>
              <TabsTrigger value="data">Data</TabsTrigger>
            </TabsList>
            <TabsContent value="account">
              <section className="rounded-xl border border-border bg-card p-5">
                <h2 className="font-medium">Signed in as</h2>
                <p className="mt-2 text-sm">{session?.name}</p>
                <p className="text-sm text-muted-foreground">{session?.email}</p>
                <p className="mt-3 text-sm text-muted-foreground">Email changes need an account API. This preview does not have one.</p>
              </section>
            </TabsContent>
            <TabsContent value="profile">
              <section className="rounded-xl border border-border bg-card p-5">
                <h2 className="font-medium">{profile.data.firstName} {profile.data.lastName}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{profile.data.headline}</p>
                <Button asChild className="mt-4">
                  <Link to={paths.profile}>Edit career profile</Link>
                </Button>
              </section>
            </TabsContent>
            <TabsContent value="appearance">
              <fieldset className="rounded-xl border border-border bg-card p-5">
                <legend className="font-medium">Theme</legend>
                <div className="mt-3 flex flex-wrap gap-4 text-sm">
                  {(["light", "dark", "system"] as ThemeChoice[]).map((choice) => (
                    <label key={choice} className="flex items-center gap-2">
                      <input type="radio" name="theme" checked={theme === choice} onChange={() => setTheme(choice)} />
                      <span className="capitalize">{choice}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </TabsContent>
            <TabsContent value="notifications">
              <SampleNotice>These switches are stored in memory for this tab. They do not send notifications.</SampleNotice>
              <div className="rounded-xl border border-border bg-card px-5">
                <Toggle label="New roles" hint="Show role activity in the workspace." checked={settings.data.notifications.jobs} onChange={(jobs) => patch({ ...settings.data!, notifications: { ...settings.data!.notifications, jobs } })} />
                <Toggle label="Follow-ups" hint="Keep follow-up reminders visible in the app." checked={settings.data.notifications.followUps} onChange={(followUps) => patch({ ...settings.data!, notifications: { ...settings.data!.notifications, followUps } })} />
                <Toggle label="Approvals" hint="Keep the approval count in the sidebar." checked={settings.data.notifications.approvals} onChange={(approvals) => patch({ ...settings.data!, notifications: { ...settings.data!.notifications, approvals } })} />
                <Toggle label="Product updates" hint="A preference only. No mail is sent." checked={settings.data.notifications.productUpdates} onChange={(productUpdates) => patch({ ...settings.data!, notifications: { ...settings.data!.notifications, productUpdates } })} />
              </div>
            </TabsContent>
            <TabsContent value="privacy">
              <SampleNotice>Privacy choices here do not change a server. Drafts already live only in this tab.</SampleNotice>
              <div className="rounded-xl border border-border bg-card px-5">
                <Toggle label="Keep drafts for this session" hint="Leave drafts in memory until you refresh." checked={settings.data.privacy.retainDraftsInSession} onChange={(retainDraftsInSession) => patch({ ...settings.data!, privacy: { ...settings.data!.privacy, retainDraftsInSession } })} />
                <Toggle label="Share usage from this preview" hint="Off by default. Nothing is transmitted either way." checked={settings.data.privacy.shareUsagePreview} onChange={(shareUsagePreview) => patch({ ...settings.data!, privacy: { ...settings.data!.privacy, shareUsagePreview } })} />
              </div>
            </TabsContent>
            <TabsContent value="data">
              <section className="space-y-4 rounded-xl border border-border bg-card p-5">
                <div>
                  <h2 className="font-medium">Export</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Downloads the career profile JSON from this preview. Passwords are not included.</p>
                  <Button className="mt-3" variant="secondary" onClick={() => void exportProfile()}>Download profile</Button>
                </div>
                <div>
                  <h2 className="font-medium">API base</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {API_BASE_URL || "Not configured"}. Reserved for a future backend. This preview does not call it.
                  </p>
                </div>
                <div>
                  <h2 className="font-medium">Delete account</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Signs you out. The sample workspace returns when the page is reloaded. No server record is deleted.</p>
                  <Button className="mt-3" variant="destructive" onClick={() => setDeleteOpen(true)}>Delete account</Button>
                </div>
              </section>
            </TabsContent>
          </Tabs>
        ) : null}
      </QueryGate>
      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open)
          if (!open) form.reset()
        }}
        title="Delete this preview account"
        description="Type DELETE to sign out. The sample data is still here after a reload."
      >
        <form
          className="space-y-3"
          noValidate
          onSubmit={form.handleSubmit(async () => {
            if (session) await remove.mutateAsync(session.email)
            signOut()
            toast.success("Signed out. Reload the page to restore the sample account.")
            navigate(paths.home)
          })}
        >
          <Field label="Confirmation" htmlFor="delete-confirm" error={form.formState.errors.confirm?.message}>
            <Input id="delete-confirm" autoComplete="off" {...form.register("confirm")} />
          </Field>
          <Button type="submit" variant="destructive" disabled={remove.isPending}>Delete and sign out</Button>
        </form>
      </Dialog>
    </div>
  )
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-sm text-muted-foreground">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  )
}
