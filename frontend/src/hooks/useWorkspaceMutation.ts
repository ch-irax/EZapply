import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { errorText } from "@/lib/utils"

export function useWorkspaceMutation<T>(fn: (input: T) => Promise<unknown>, success?: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await client.invalidateQueries()
      if (success) toast.success(success)
    },
    onError: (error: unknown) => toast.error(errorText(error)),
  })
}
