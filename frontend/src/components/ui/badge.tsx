import { cn } from "@/lib/utils"
import type { ReactNode } from "react"

export function Badge({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium", className)}>{children}</span>
}
