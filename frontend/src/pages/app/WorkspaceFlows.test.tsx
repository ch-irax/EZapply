import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it } from "vitest"
import { resetDb } from "@/mocks/db"
import { ApprovalsPage } from "@/pages/app/ApprovalsPage"
import { JobsPage } from "@/pages/app/JobsPage"
import { OutreachPage } from "@/pages/app/OutreachPage"
import { AuthProvider } from "@/state/auth"

function renderWithProviders(ui: React.ReactNode, initialEntry: string, path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path={path} element={ui} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  )
}

describe("workspace flows", () => {
  beforeEach(() => {
    sessionStorage.clear()
    resetDb()
  })

  it("closes the approval editor after saving a valid edit", async () => {
    const user = userEvent.setup()
    renderWithProviders(<ApprovalsPage />, "/app/approvals", "/app/approvals")

    const editButtons = await screen.findAllByRole("button", { name: "Edit" })
    await user.click(editButtons[0])

    const textarea = screen.getByLabelText("Draft message")
    await user.clear(textarea)
    await user.type(textarea, "Updated outreach message for the hiring team.")
    await user.click(screen.getByRole("button", { name: "Save edit" }))

    await waitFor(() => {
      expect(screen.queryByLabelText("Draft message")).not.toBeInTheDocument()
    })
    expect(screen.getByText("Updated outreach message for the hiring team.")).toBeInTheDocument()
  })

  it("handles an invalid kind query parameter on OutreachPage and supports starting a new draft", async () => {
    const user = userEvent.setup()
    renderWithProviders(<OutreachPage />, "/app/outreach?kind=invalid_kind", "/app/outreach")

    expect(await screen.findByRole("heading", { name: "Outreach" })).toBeInTheDocument()
    const historyButtons = await screen.findAllByRole("button", { name: /Connection note|Recruiter|Referral|Application email|Follow-up|Thank-you/i })
    await user.click(historyButtons[0])

    const newDraftButton = await screen.findByRole("button", { name: "New draft" })
    await user.click(newDraftButton)
    expect(screen.queryByRole("button", { name: "New draft" })).not.toBeInTheDocument()
  })

  it("clears the search query from URL params when clearing job filters", async () => {
    const user = userEvent.setup()
    renderWithProviders(<JobsPage />, "/app/jobs?q=Northline", "/app/jobs")

    const searchInput = await screen.findByLabelText("Search roles")
    expect(searchInput).toHaveValue("Northline")

    await user.click(screen.getByRole("button", { name: "Clear filters" }))
    expect(searchInput).toHaveValue("")
  })
})
