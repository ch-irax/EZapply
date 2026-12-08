import { usesMockData, API_BASE_URL } from "@/lib/api"

export function assertMock() {
  if (!usesMockData()) {
    const target = API_BASE_URL || "the configured API base URL"
    throw new Error(`Preview data is off, and this frontend is not wired to ${target} yet.`)
  }
}

export function wait() {
  const ms = import.meta.env.MODE === "test" ? 0 : 140
  return new Promise((resolve) => setTimeout(resolve, ms))
}
