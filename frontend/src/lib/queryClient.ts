import { QueryClient } from "@tanstack/react-query"

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 5_000 },
  },
})

export const queryKeys = {
  profile: ["profile"] as const,
  jobs: ["jobs"] as const,
  people: ["people"] as const,
  messages: ["messages"] as const,
  approvals: ["approvals"] as const,
  followUps: ["followUps"] as const,
  resumes: ["resumes"] as const,
  activity: ["activity"] as const,
  analytics: ["analytics"] as const,
  settings: ["settings"] as const,
}
