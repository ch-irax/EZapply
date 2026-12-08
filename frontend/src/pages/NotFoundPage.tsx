import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { paths } from "@/routes/paths"

export function NotFoundPage() {
  useDocumentTitle("Page not found")
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5">
      <p className="text-sm text-muted-foreground">404</p>
      <h1 className="mt-2 font-display text-4xl">This page is not in EZapply</h1>
      <p className="mt-3 text-sm text-muted-foreground">The link may be old, or the address was typed by hand.</p>
      <Button asChild className="mt-6 w-fit">
        <Link to={paths.home}>Back home</Link>
      </Button>
    </main>
  )
}
