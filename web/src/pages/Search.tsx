// Results for the box in the top bar, for the country the toggle is on.
import { Link, useSearchParams } from 'react-router'
import { PageHeader, Row, Rows } from '../components/layout'
import { Card, ErrorState, Loading } from '../components/ui'
import { useSearch } from '../lib/planner'
import { useProfile } from '../lib/profile'

export function SearchPage() {
  const [params] = useSearchParams()
  const query = params.get('q') ?? ''
  const wanted = query.trim().toLowerCase()
  const profile = useProfile()
  const remote = useSearch(query)
  // The names of the profile's own pages are only known here.
  const pages = (profile.data?.sections ?? []).filter((s) => wanted && s.label.toLowerCase().includes(wanted))
  const groups = [
    ...(pages.length
      ? [{ title: 'Pages', hits: pages.map((s) => ({ key: s.key, text: s.label, to: `/profile/${s.key}`, detail: null })) }]
      : []),
    ...(remote.data ?? []),
  ]

  return (
    <>
      <PageHeader title={wanted ? `Results for “${query.trim()}”` : 'Search'} />
      {remote.error ? (
        <ErrorState error={remote.error} onRetry={() => void remote.refetch()} />
      ) : wanted && remote.isLoading ? (
        <Loading />
      ) : groups.length ? (
        <div className="grid items-start gap-6 md:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => (
            <Card key={group.title} title={group.title}>
              <Rows>
                {group.hits.map((hit) => (
                  <Row
                    key={hit.key}
                    label={
                      <Link to={hit.to} className="block min-h-11 py-2 text-accent">
                        {hit.text}
                        {hit.detail && <span className="block text-xs text-text-muted">{hit.detail}</span>}
                      </Link>
                    }
                  />
                ))}
              </Rows>
            </Card>
          ))}
        </div>
      ) : (
        <p className="text-sm text-text-muted">
          {wanted ? 'Nothing matches.' : 'Type a programme, task, file name, subject, test or project in the box above.'}
        </p>
      )}
    </>
  )
}
