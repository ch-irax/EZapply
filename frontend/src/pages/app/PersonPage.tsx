import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "react-router-dom"
import { PageHeader, QueryGate, SampleNotice } from "@/components/common/PageState"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PERSON_CATEGORY_LABEL } from "@/constants/labels"
import { useDocumentTitle } from "@/hooks/useDocumentTitle"
import { queryKeys } from "@/lib/queryClient"
import { paths } from "@/routes/paths"
import { peopleService } from "@/services"

export function PersonPage() {
  const { personId = "" } = useParams()
  const query = useQuery({ queryKey: [...queryKeys.people, personId], queryFn: () => peopleService.get(personId) })
  useDocumentTitle(query.data?.name ?? "Person")

  return (
    <QueryGate isLoading={query.isLoading} isError={query.isError} error={query.error} onRetry={() => void query.refetch()}>
      {query.data ? (
        <div>
          <SampleNotice>Fictional sample profile. No contact details are available, and there is no external profile to open.</SampleNotice>
          <PageHeader
            eyebrow={PERSON_CATEGORY_LABEL[query.data.category]}
            title={query.data.name}
            description={`${query.data.role} at ${query.data.company}, ${query.data.location}.`}
            actions={
              <Button asChild>
                <Link to={`${paths.outreach}?person=${query.data.id}`}>Draft outreach</Link>
              </Button>
            }
          />
          <section className="rounded-xl border border-border bg-card p-5">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted-foreground">Relevance</dt>
                <dd className="font-display text-4xl">{query.data.relevance}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">Source</dt>
                <dd>{query.data.source}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-sm text-muted-foreground">Why this score</dt>
                <dd className="mt-1 text-sm leading-6">{query.data.relevanceNote}</dd>
              </div>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge>Sample profile</Badge>
              <Badge>No email</Badge>
              <Badge>No phone</Badge>
              <Badge>No external link</Badge>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              A connected product could open a professional profile here. This preview keeps the destination closed so a fictional person is never treated as a real contact.
            </p>
          </section>
        </div>
      ) : null}
    </QueryGate>
  )
}
