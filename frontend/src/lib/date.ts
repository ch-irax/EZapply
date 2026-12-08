import type { FollowUp } from "@/types/domain"

export function parseISODate(iso: string) {
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number)
  return new Date(year || 1970, (month || 1) - 1, day || 1)
}

export function addDaysISO(days: number, from = new Date()) {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  date.setDate(date.getDate() + days)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${day}`
}

export function formatDate(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parseISODate(iso))
}

export function formatWhen(iso: string) {
  if (!iso.includes("T")) return formatDate(iso)
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date)
}

export function dueLabel(isoDate: string, now = new Date()) {
  const due = parseISODate(isoDate)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diff = Math.round((due.getTime() - today.getTime()) / 86_400_000)
  if (diff === 0) return "Due today"
  if (diff === 1) return "Due tomorrow"
  if (diff > 1) return `Due in ${diff} days`
  if (diff === -1) return "1 day overdue"
  return `${Math.abs(diff)} days overdue`
}

export function followUpStatus(item: FollowUp, now = new Date()): "completed" | "overdue" | "upcoming" {
  if (item.completed) return "completed"
  const due = parseISODate(item.dueOn)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return due < today ? "overdue" : "upcoming"
}
