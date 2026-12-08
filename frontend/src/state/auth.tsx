import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import { SESSION_KEY } from "@/constants/sample"
import type { SessionUser } from "@/types/domain"

type AuthValue = {
  session: SessionUser | null
  signIn: (session: SessionUser) => void
  signOut: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

function readSession(): SessionUser | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SessionUser>
    if (!parsed.email || !parsed.name) return null
    return { email: parsed.email, name: parsed.name }
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionUser | null>(() => readSession())

  const signIn = useCallback((next: SessionUser) => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ name: next.name, email: next.email }))
    setSession({ name: next.name, email: next.email })
  }, [])

  const signOut = useCallback(() => {
    sessionStorage.removeItem(SESSION_KEY)
    setSession(null)
  }, [])

  const value = useMemo(() => ({ session, signIn, signOut }), [session, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error("useAuth must be used inside AuthProvider")
  return value
}
