import { Navigate, Outlet, useLocation } from "react-router-dom"
import { paths } from "@/routes/paths"
import { useAuth } from "@/state/auth"

export function RequireAuth() {
  const { session } = useAuth()
  const location = useLocation()
  if (!session) return <Navigate to={paths.login} replace state={{ from: location.pathname }} />
  return <Outlet />
}

export function RedirectIfAuthed() {
  const { session } = useAuth()
  if (session) return <Navigate to={paths.app} replace />
  return <Outlet />
}
