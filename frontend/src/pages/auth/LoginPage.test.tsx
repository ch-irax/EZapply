import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it } from "vitest"
import { SAMPLE_ACCOUNT } from "@/constants/sample"
import { resetDb } from "@/mocks/db"
import { LoginPage } from "@/pages/auth/AuthPages"
import { AuthProvider } from "@/state/auth"

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/app" element={<h1>Workspace</h1>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe("login", () => {
  beforeEach(() => {
    sessionStorage.clear()
    resetDb()
  })

  it("shows a validation message before calling the preview account", async () => {
    const user = userEvent.setup()
    renderLogin()
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByText("Enter a valid email.")).toBeInTheDocument()
  })

  it("signs in the sample account", async () => {
    const user = userEvent.setup()
    renderLogin()
    await user.type(screen.getByLabelText("Email"), SAMPLE_ACCOUNT.email)
    await user.type(screen.getByLabelText("Password"), SAMPLE_ACCOUNT.password)
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByRole("heading", { name: "Workspace" })).toBeInTheDocument()
  })

  it("rejects a wrong password", async () => {
    const user = userEvent.setup()
    renderLogin()
    await user.type(screen.getByLabelText("Email"), SAMPLE_ACCOUNT.email)
    await user.type(screen.getByLabelText("Password"), "not-the-password")
    await user.click(screen.getByRole("button", { name: "Sign in" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("does not match")
  })
})
