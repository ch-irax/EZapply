import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Link } from "react-router-dom"
import { EmptyState, PageHeader, QueryGate, SampleNotice } from "@/components/common/PageState"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input, Select } from "@/components/ui/input"
import { PERSON_CATEGORIES, PERSON_CATEGORY_LABEL } from "@/constants/labels"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { queryKeys } from "@/lib/queryClient"
import { paths } from "@/routes/paths"
import { peopleService } from "@/services"
import type { PersonCategory } from "@/types/domain"

export function PeoplePage() {
  useDocumentTitle("People")
  const query = useQuery({ queryKey: queryKeys.people, queryFn: () => peopleService.list() })
  const [text, setText] = useState("")
  const [category, setCategory] = useState<PersonCategory | "any">("any")
  const [company, setCompany] = useState("any")
  const companies = [...new Set(query.data?.map((person) => person.company) ?? [])]
  const visible = (query.data ?? [])
    .filter((person) => (category === "any" ? true : person.category === category))
    .filter((person) => (company === "any" ? true : person.company === company))
    .filter((person) => {
      const queryText = text.trim().toLowerCase()
      if (!queryText) return true
      return `${person.name} ${person.role} ${person.company} ${person.location}`.toLowerCase().includes(queryText)
    })
    .sort((a, b) => b.relevance - a.relevance)

  return (
    <div>
      <PageHeader eyebrow="Directory" title="People" description="HR, talent, recruiters, hiring managers, and employees for the sample companies." />
      <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
        <SampleNotice>These profiles are fictional. They are not real people and have no email addresses, phone numbers, or external profile links.</SampleNotice>
        <div className="mb-4 grid gap-3 md:grid-cols-4">
          <Input aria-label="Search people" value={text} placeholder="Search name, role, company" onChange={(event) => setText(event.target.value)} />
          <Select aria-label="Category" value={category} onChange={(event) => setCategory(event.target.value as PersonCategory | "any")}>
            <option value="any">All categories</option>
            {PERSON_CATEGORIES.map((item) => (
              <option key={item} value={item}>{PERSON_CATEGORY_LABEL[item]}</option>
            ))}
          </Select>
          <Select aria-label="Company" value={company} onChange={(event) => setCompany(event.target.value)}>
            <option value="any">All companies</option>
            {companies.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </Select>
          <Button variant="secondary" onClick={() => { setText(""); setCategory("any"); setCompany("any") }}>Clear filters</Button>
        </div>
        {visible.length === 0 ? (
          <EmptyState title="No sample profiles" body="Try another company or category. The directory only contains the six fictional profiles." />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {visible.map((person) => (
              <li key={person.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-medium">
                      <Link className="underline" to={paths.person(person.id)}>{person.name}</Link>
                    </h2>
                    <p className="text-sm text-muted-foreground">{person.role} · {person.company}</p>
                  </div>
                  <p className="font-display text-3xl tabular-nums">{person.relevance}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge>{PERSON_CATEGORY_LABEL[person.category]}</Badge>
                  <Badge>{person.location}</Badge>
                  <Badge>{person.source}</Badge>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">{person.relevanceNote}</p>
              </li>
            ))}
          </ul>
        )}
      </QueryGate>
    </div>
  )
}
