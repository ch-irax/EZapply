import { useEffect, useRef, useState, type FormEvent } from "react"
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { useQuery } from "@tanstack/react-query"
import * as DropdownMenu from "@radix-ui/react-dropdown-menu"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { gsap } from "gsap"
import {
  BarChart3,
  Bell,
  Briefcase,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Search,
  Settings,
  UserRound,
  Users,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { GsapEnter } from "@/components/common/GsapEnter"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { queryKeys } from "@/lib/queryClient"
import { cn } from "@/lib/utils"
import { paths } from "@/routes/paths"
import { approvalService, authService, followUpService } from "@/services"
import { useAuth } from "@/state/auth"

const nav = [
  { to: paths.app, label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: paths.profile, label: "Career profile", icon: UserRound },
  { to: paths.resume, label: "Resume", icon: FileText },
  { to: paths.jobs, label: "Jobs", icon: Briefcase },
  { to: paths.people, label: "People", icon: Users },
  { to: paths.outreach, label: "Outreach", icon: MessageSquare },
  { to: paths.applications, label: "Applications", icon: Briefcase },
  { to: paths.followUps, label: "Follow-ups", icon: Bell },
  { to: paths.approvals, label: "Approvals", icon: MessageSquare },
  { to: paths.analytics, label: "Analytics", icon: BarChart3 },
  { to: paths.settings, label: "Settings", icon: Settings },
]

function NavItems({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const approvals = useQuery({ queryKey: queryKeys.approvals, queryFn: () => approvalService.list() })
  const followUps = useQuery({ queryKey: queryKeys.followUps, queryFn: () => followUpService.list() })
  const pending = approvals.data?.filter((item) => item.status === "pending").length ?? 0
  const overdue = followUps.data?.filter((item) => item.status === "overdue").length ?? 0

  return (
    <nav className="flex flex-col gap-1" aria-label="Workspace">
      {nav.map((item) => {
        const badge = item.to === paths.approvals ? pending : item.to === paths.followUps ? overdue : 0
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm",
                isActive ? "bg-primary text-primary-foreground" : "hover:bg-muted",
              )
            }
          >
            <item.icon className="h-4 w-4 shrink-0" aria-hidden />
            <span className={collapsed ? "sr-only" : "flex-1"}>{item.label}</span>
            {!collapsed && badge > 0 ? <span className="rounded-md bg-background/80 px-1.5 text-xs">{badge}</span> : null}
          </NavLink>
        )
      })}
    </nav>
  )
}

export function AppShell() {
  const { session, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState("")
  const mainRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const node = mainRef.current
    if (!node) return
    const context = gsap.context(() => {
      const media = gsap.matchMedia()
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(node, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.28, ease: "power2.out" })
      })
    }, node)
    return () => context.revert()
  }, [location.pathname])

  function search(event: FormEvent) {
    event.preventDefault()
    navigate(`${paths.jobs}?q=${encodeURIComponent(query.trim())}`)
  }

  return (
    <div className="min-h-screen bg-background text-foreground md:flex">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className={cn("sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-card p-3 md:flex", collapsed ? "w-[4.5rem]" : "w-60")}>
        <div className="mb-4 flex items-center justify-between px-2">
          {collapsed ? <span className="font-display text-lg">Ez</span> : <span className="font-display text-xl">EZapply</span>}
          <button type="button" className="rounded-md p-1 text-sm hover:bg-muted" onClick={() => setCollapsed((value) => !value)} aria-pressed={collapsed}>
            {collapsed ? "»" : "«"}
            <span className="sr-only">{collapsed ? "Expand sidebar" : "Collapse sidebar"}</span>
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <NavItems collapsed={collapsed} />
        </div>
        <p className={cn("mt-3 px-2 text-xs text-muted-foreground", collapsed && "sr-only")}>Sample workspace. Nothing is sent for you.</p>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background/90 px-4 py-3 backdrop-blur">
          <DialogPrimitive.Root open={menuOpen} onOpenChange={setMenuOpen}>
            <DialogPrimitive.Trigger asChild>
              <Button variant="outline" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu className="h-4 w-4" />
              </Button>
            </DialogPrimitive.Trigger>
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 md:hidden" />
              <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto border-r border-border bg-card p-4 md:hidden">
                <GsapEnter axis="x">
                  <div className="mb-4 flex items-center justify-between">
                    <DialogPrimitive.Title className="font-display text-xl">EZapply</DialogPrimitive.Title>
                    <DialogPrimitive.Description className="sr-only">Workspace navigation</DialogPrimitive.Description>
                    <DialogPrimitive.Close className="rounded-md p-1" aria-label="Close menu">
                      <X className="h-4 w-4" />
                    </DialogPrimitive.Close>
                  </div>
                  <NavItems onNavigate={() => setMenuOpen(false)} />
                </GsapEnter>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
          <form onSubmit={search} className="flex min-w-0 flex-1 items-center gap-2">
            <label className="sr-only" htmlFor="workspace-search">
              Search roles
            </label>
            <Input id="workspace-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search roles" />
            <Button type="submit" variant="secondary" aria-label="Search roles">
              <Search className="h-4 w-4" />
            </Button>
          </form>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium">
              {session?.name ?? "Account"}
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="z-50 min-w-44 rounded-lg border border-border bg-card p-1 shadow-lg" align="end" sideOffset={8}>
                <DropdownMenu.Item asChild>
                  <NavLink to={paths.settings} className="block rounded-md px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-muted">
                    Settings
                  </NavLink>
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-muted"
                  onSelect={() => {
                    void authService.logout()
                    signOut()
                    toast.success("Signed out")
                    navigate(paths.home)
                  }}
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </header>
        <main id="main" tabIndex={-1} className="px-4 py-6 md:px-8 md:py-8">
          <div ref={mainRef} className="mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
