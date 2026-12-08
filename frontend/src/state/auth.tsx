import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { onAuthExpired, readStoredAuth, writeStoredAuth } from "@/lib/api"
import type { SessionUser } from "@/types/domain"

type AuthValue = {
  session: SessionUser | null
  signIn: (session: SessionUser) => void
  signOut: () => void
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionUser | null>(() => {
    const stored = readStoredAuth()
    return stored ? { name: stored.name, email: stored.email } : null
  })

  useEffect(() => {
    return onAuthExpired(() => {
      setSession(null)
    })
  }, [])

  const signIn = useCallback((next: SessionUser) => {
    const existing = readStoredAuth()
    writeStoredAuth({
      name: next.name,
      email: next.email,
      accessToken: next.accessToken ?? existing?.accessToken,
      refreshToken: next.refreshToken ?? existing?.refreshToken,
    })
    setSession({ name: next.name, email: next.email })
  }, [])

  const signOut = useCallback(() => {
    writeStoredAuth(null)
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
