import { Link, Outlet } from "react-router-dom"
import { paths } from "@/routes/paths"

export function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-primary p-12 text-primary-foreground lg:flex">
        <Link to={paths.home} className="font-display text-3xl">
          EZapply
        </Link>
        <div>
          <p className="max-w-md font-display text-4xl leading-tight">Nothing is sent until you approve it.</p>
          <p className="mt-4 max-w-sm text-primary-foreground/80">
            A sample workspace for roles, people, and drafts. Your mail and LinkedIn stay in your hands.
          </p>
        </div>
        <p className="text-sm text-primary-foreground/70">Preview frontend. No server account is created.</p>
      </aside>
      <div className="flex flex-col px-5 py-8">
        <div className="mb-8 flex items-center justify-between">
          <Link to={paths.home} className="font-display text-2xl lg:hidden">
            EZapply
          </Link>
          <Link to={paths.home} className="text-sm text-muted-foreground">
            Back home
          </Link>
        </div>
        <div className="mx-auto w-full max-w-md flex-1">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
