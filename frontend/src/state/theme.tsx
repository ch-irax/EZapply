import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { THEME_KEY } from "@/constants/sample"
import type { ThemeChoice } from "@/types/domain"

type ThemeValue = {
  theme: ThemeChoice
  resolved: "light" | "dark"
  setTheme: (theme: ThemeChoice) => void
}

const ThemeContext = createContext<ThemeValue | null>(null)

function readTheme(): ThemeChoice {
  const stored = localStorage.getItem(THEME_KEY)
  if (stored === "light" || stored === "dark" || stored === "system") return stored
  return "system"
}

function resolve(theme: ThemeChoice): "light" | "dark" {
  if (theme === "dark") return "dark"
  if (theme === "light") return "light"
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(() => readTheme())
  const [resolved, setResolved] = useState<"light" | "dark">(() => resolve(readTheme()))

  useEffect(() => {
    const apply = () => {
      const next = resolve(theme)
      document.documentElement.classList.toggle("dark", next === "dark")
      setResolved(next)
    }
    apply()
    localStorage.setItem(THEME_KEY, theme)
    if (theme !== "system") return
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    media.addEventListener("change", apply)
    return () => media.removeEventListener("change", apply)
  }, [theme])

  const value = useMemo(() => ({ theme, resolved, setTheme: setThemeState }), [theme, resolved])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error("useTheme must be used inside ThemeProvider")
  return value
}
