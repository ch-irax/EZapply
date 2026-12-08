import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "react-router-dom"
import { Toaster } from "sonner"
import { queryClient } from "@/lib/queryClient"
import { router } from "@/routes/router"
import { AuthProvider } from "@/state/auth"
import { ThemeProvider, useTheme } from "@/state/theme"

function Notifications() {
  const { resolved } = useTheme()
  return <Toaster theme={resolved} position="top-right" richColors closeButton />
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
          <Notifications />
        </QueryClientProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
