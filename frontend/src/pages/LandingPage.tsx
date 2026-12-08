import { useEffect, useRef } from "react"
import { Link } from "react-router-dom"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import { Button } from "@/components/ui/button"
import { paths } from "@/routes/paths"
import { useAuth } from "@/state/auth"

const faqs = [
  {
    q: "Does EZapply apply to jobs for me?",
    a: "No. You move a role from one stage to the next yourself. The product is a record of your search, not an applicant that acts on your behalf.",
  },
  {
    q: "Will it send LinkedIn messages or email?",
    a: "No. Drafts wait in the approval centre. You copy them and open LinkedIn or your mail app. Sending stays with you.",
  },
  {
    q: "Where does a match score come from?",
    a: "In this preview it is a weighted comparison of the career profile and the role: skills, years, projects, and a light education check. The weights are shown on the match page. It is not an AI judgement.",
  },
  {
    q: "Are the people real?",
    a: "No. The directory is fictional. There are no phone numbers, no personal email addresses, and no real profile links.",
  },
  {
    q: "What happens if I upload a resume?",
    a: "The file name is stored in this browser session. The preview does not read the file. Any extraction you see is labelled sample text.",
  },
  {
    q: "Is the account on a server?",
    a: "Not in this frontend. Sign-in creates a session in this tab. A later API can replace the mock services without changing the screens.",
  },
]

function useLandingMotion() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    gsap.registerPlugin(ScrollTrigger)
    const context = gsap.context(() => {
      const media = gsap.matchMedia()
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-hero]", { opacity: 0, y: 14, duration: 0.55, stagger: 0.06, ease: "power2.out" })
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
          gsap.from(el, {
            opacity: 0,
            y: 18,
            duration: 0.55,
            ease: "power2.out",
            scrollTrigger: { trigger: el, start: "top 88%" },
          })
        })
      })
    }, root)
    return () => context.revert()
  }, [])
  return ref
}

export function LandingPage() {
  const ref = useLandingMotion()
  const { session } = useAuth()
  const primary = session ? paths.app : paths.signup

  return (
    <div ref={ref} className="min-h-screen bg-background text-foreground">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3">
          <a href="#main" className="font-display text-2xl">
            EZapply
          </a>
          <nav className="hidden items-center gap-6 text-sm md:flex" aria-label="Page">
            <a href="#product">Product</a>
            <a href="#how">How it works</a>
            <a href="#preview">Preview</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to={paths.login}>Sign in</Link>
            </Button>
            <Button asChild size="sm">
              <Link to={primary}>{session ? "Open workspace" : "Create account"}</Link>
            </Button>
          </div>
        </div>
      </header>
      <main id="main">
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-14 md:grid-cols-[1.1fr_0.9fr] md:pt-20">
          <div>
            <p data-hero className="text-sm font-semibold text-primary">
              A job search with a paper trail
            </p>
            <h1 data-hero className="mt-3 font-display text-5xl leading-[1.05] tracking-tight md:text-6xl">
              Line up the role, the person, and the note.
            </h1>
            <p data-hero className="mt-5 max-w-xl text-lg leading-8 text-muted-foreground">
              EZapply keeps discovery, outreach, and follow-ups in one workspace. Drafts stay drafts until you approve them. Nothing is applied or sent for you.
            </p>
            <div data-hero className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to={primary}>{session ? "Open the sample workspace" : "Start with the sample workspace"}</Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <a href="#how">See how it works</a>
              </Button>
            </div>
          </div>
          <div data-hero className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Sample workspace</p>
            <div className="mt-4 space-y-3">
              <article className="rounded-xl border border-border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-medium">Frontend engineer</h2>
                    <p className="text-sm text-muted-foreground">Northline · Bengaluru · Hybrid</p>
                  </div>
                  <p className="font-display text-3xl">86</p>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">Weighted skill overlap. Not an AI score.</p>
              </article>
              <article className="rounded-xl border border-border p-4">
                <h2 className="font-medium">Rohan Iyer</h2>
                <p className="text-sm text-muted-foreground">Fictional talent partner · Northline</p>
                <p className="mt-2 text-sm">Connection draft is waiting for approval.</p>
              </article>
            </div>
          </div>
        </section>

        <section className="border-y border-border py-8">
          <p className="mx-auto max-w-6xl px-5 text-sm text-muted-foreground">
            Sample companies in the preview: Northline, Harbor Studio, Paperkite, Lumenfield, Bramble, Kite & Cedar.
          </p>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-5 py-16" data-reveal>
          <h2 className="font-display text-4xl">How EZapply works</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-4">
            {[
              ["01", "Profile", "Write the work you want, the skills you have, and the locations you will take."],
              ["02", "Discover", "Review roles and fictional people scored against that profile."],
              ["03", "Draft", "Pick a tone and edit a sample message. It is not generated by a model here."],
              ["04", "Approve", "Copy the note and open the destination yourself. Then mark it done."],
            ].map(([step, title, body]) => (
              <li key={step} className="rounded-xl border border-border bg-card p-4">
                <p className="text-sm text-muted-foreground">{step}</p>
                <h3 className="mt-2 font-display text-2xl">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="product" className="mx-auto grid max-w-6xl gap-4 px-5 pb-16 md:grid-cols-2" data-reveal>
          <Feature title="Match scores you can read" body="Skills, years, projects, and education each have a weight. Missing skills are listed next to the number." />
          <Feature title="A directory that stays fictional" body="HR, talent, recruiters, hiring managers, and employees are sample profiles. No contact details are invented." />
          <Feature title="Outreach that waits" body="Connection notes, recruiter messages, referrals, application emails, follow-ups, and thank-you notes share one editor." />
          <Feature title="A board for the whole search" body="Move a role from discovered to offer, rejection, or archive. Follow-ups keep a date next to the company." />
        </section>

        <section id="preview" className="mx-auto grid max-w-6xl gap-4 px-5 pb-16 md:grid-cols-3" data-reveal>
          <Preview title="Job matching" body="An 86 on Northline means the listed skills overlap. CSS is missing. The page says so." />
          <Preview title="People" body="Six fictional profiles, each with a hand-set relevance note and the source “Fictional sample directory”." />
          <Preview title="Outreach" body="Edit the draft, save it, and review the recipient before you copy anything." />
        </section>

        <section id="benefits" className="mx-auto max-w-6xl px-5 pb-16" data-reveal>
          <h2 className="font-display text-4xl">What you keep</h2>
          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            <Feature title="One place for the search" body="Roles, people, drafts, and dates stay together instead of living in five tabs." />
            <Feature title="A record of what you meant to say" body="Approved and rejected drafts remain visible after you decide." />
            <Feature title="No surprise applications" body="Status changes are yours. External sites open only after a confirmation." />
          </ul>
        </section>

        <section id="faq" className="mx-auto max-w-3xl px-5 pb-16" data-reveal>
          <h2 className="font-display text-4xl">Questions</h2>
          <div className="mt-6 divide-y divide-border rounded-xl border border-border bg-card">
            {faqs.map((item) => (
              <details key={item.q} className="px-4 py-3">
                <summary className="cursor-pointer font-medium">{item.q}</summary>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20" data-reveal>
          <div className="rounded-2xl bg-primary px-6 py-10 text-primary-foreground md:px-10">
            <h2 className="font-display text-4xl">Open the sample workspace</h2>
            <p className="mt-3 max-w-xl text-primary-foreground/80">Use the published sample account or create a tab-local one. The roles and people are the same preview data.</p>
            <Button asChild size="lg" variant="secondary" className="mt-6">
              <Link to={paths.login}>Sign in</Link>
            </Button>
          </div>
        </section>
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-muted-foreground">
          <p>EZapply preview. Sample data only.</p>
          <div className="flex gap-4">
            <Link to={paths.login}>Sign in</Link>
            <Link to={paths.signup}>Create account</Link>
            <a href="#faq">FAQ</a>
          </div>
        </div>
      </footer>
    </div>
  )
}

function Feature({ title, body }: { title: string; body: string }) {
  return (
    <article className="rounded-xl border border-border bg-card p-5">
      <h3 className="font-display text-2xl">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
    </article>
  )
}

function Preview({ title, body }: { title: string; body: string }) {
  return (
    <article className="rounded-xl border border-border p-5">
      <h3 className="font-medium">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{body}</p>
    </article>
  )
}
