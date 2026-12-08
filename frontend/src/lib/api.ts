import { z } from "zod"
import { SESSION_KEY } from "@/constants/sample"

/**
 * Base URL for the EZapply FastAPI backend.
 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL?.trim() || "http://localhost:8000").replace(/\/+$/, "")

export function usesMockData() {
  return import.meta.env.VITE_USE_MOCK !== "false"
}

type StoredAuth = {
  name: string
  email: string
  accessToken?: string
  refreshToken?: string
}

const AUTH_EXPIRED_EVENT = "ezapply:auth-expired"

export function readStoredAuth(): StoredAuth | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredAuth>
    if (!parsed.email || !parsed.name) return null
    return {
      name: parsed.name,
      email: parsed.email,
      accessToken: parsed.accessToken,
      refreshToken: parsed.refreshToken,
    }
  } catch {
    return null
  }
}

export function writeStoredAuth(auth: StoredAuth | null) {
  if (!auth) {
    sessionStorage.removeItem(SESSION_KEY)
    return
  }
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(auth))
}

export function onAuthExpired(listener: () => void) {
  window.addEventListener(AUTH_EXPIRED_EVENT, listener)
  return () => window.removeEventListener(AUTH_EXPIRED_EVENT, listener)
}

function notifyAuthExpired() {
  writeStoredAuth(null)
  window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
}

export class ApiError extends Error {
  status: number
  code: string

  constructor(message: string, status: number, code = "api_error") {
    super(message)
    this.status = status
    this.code = code
  }
}

const errorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
})

async function extractError(response: Response): Promise<ApiError> {
  try {
    const data: unknown = await response.json()
    const parsed = errorEnvelopeSchema.safeParse(data)
    if (parsed.success) {
      return new ApiError(parsed.data.error.message, response.status, parsed.data.error.code)
    }
  } catch {
    // ignore non-JSON error bodies
  }
  return new ApiError(response.statusText || "Request failed.", response.status)
}

const refreshResponseSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  user: z.object({
    name: z.string(),
    email: z.string(),
  }),
})

let inflightRefresh: Promise<string | null> | null = null

async function tryRefreshAccessToken(): Promise<string | null> {
  if (inflightRefresh) return inflightRefresh

  inflightRefresh = (async () => {
    const current = readStoredAuth()
    if (!current?.refreshToken) return null

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: current.refreshToken }),
      })
      if (!response.ok) return null
      const json: unknown = await response.json()
      const parsed = refreshResponseSchema.safeParse(json)
      if (!parsed.success) return null

      writeStoredAuth({
        name: parsed.data.user.name,
        email: parsed.data.user.email,
        accessToken: parsed.data.access_token,
        refreshToken: parsed.data.refresh_token,
      })
      return parsed.data.access_token
    } catch {
      return null
    } finally {
      inflightRefresh = null
    }
  })()

  return inflightRefresh
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string
    body?: unknown
    formData?: FormData
    auth?: boolean
    schema?: z.ZodType<T>
  } = {},
): Promise<T> {
  const { method = "GET", body, formData, auth = true, schema } = options

  const buildHeaders = (token?: string): Record<string, string> => {
    const headers: Record<string, string> = {}
    if (!formData) headers["Content-Type"] = "application/json"
    if (auth && token) headers.Authorization = `Bearer ${token}`
    return headers
  }

  const stored = readStoredAuth()
  const url = `${API_BASE_URL}/api/v1${path}`
  const requestInit = (token?: string): RequestInit => ({
    method,
    headers: buildHeaders(token),
    body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
  })

  let response = await fetch(url, requestInit(stored?.accessToken))

  if (response.status === 401 && auth) {
    const refreshedToken = await tryRefreshAccessToken()
    if (refreshedToken) {
      response = await fetch(url, requestInit(refreshedToken))
    } else {
      notifyAuthExpired()
      throw await extractError(response)
    }
  }

  if (!response.ok) {
    throw await extractError(response)
  }

  const payload: unknown = await response.json()
  if (schema) {
    const validated = schema.safeParse(payload)
    if (!validated.success) {
      throw new ApiError("Unexpected response format from server.", 502, "invalid_response")
    }
    return validated.data
  }
  return payload as T
}
