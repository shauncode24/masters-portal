// Finds words in the records already loaded for this account.
import { Link, useSearchParams } from 'react-router'
import { PageHeader, Row, Rows } from '../components/layout'
import { Card, ErrorState, Field, Loading } from '../components/ui'
import { useSearch } from '../lib/planner'
import { useProfile, type Profile } from '../lib/profile'

interface Item {
  key: string
  text: string | null
  to: string
  also?: (string | null | undefined)[]
}

function search(profile: Profile, query: string) {
  const wanted = query.trim().toLowerCase()
  const match = (items: Item[]) =>
    wanted
      ? items.filter((item) =>
          [item.text, ...(item.also ?? [])].some((value) => value?.toLowerCase().includes(wanted)),
        )
      : []

  const groups = [
    {
      title: 'Profile',
      hits: match([
        ...profile.sections.map((s) => ({ key: s.key, text: s.label, to: `/profile/${s.key}` })),
        ...profile.tests.map((t) => ({ key: t.id, text: t.name, to: '/profile/tests' })),
      ]),
    },
    {
      title: 'Experience and projects',
      hits: match(
        profile.experiences.map((e) => ({
          key: e.id,
          text: e.title,
          also: [e.organisation, e.role, e.description],
          to: e.kind === 'project' ? '/profile/projects' : '/profile/experience',
        })),
      ),
    },
    {
      title: 'Subjects and courses',
      hits: match([
        ...profile.educations.flatMap((education) =>
          education.subjects.map((s) => ({
            key: s.id,
            text: s.name,
            also: [s.code],
            to: `/profile/${education.level}`,
          })),
        ),
        ...profile.semesters.flatMap((semester) =>
          semester.courses.map((c) => ({
            key: c.id,
            text: c.name,
            also: [c.code],
            to: '/profile/bachelor',
          })),
        ),
      ]),
    },
  ]
  return groups.filter((group) => group.hits.length)
}

export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const profile = useProfile()
  // Programmes, requirements, notes, funding, letters, expenses, tasks, syllabus, visa and files come
  // from the server for the country the toggle is on; the profile's own records are matched here.
  const remote = useSearch(query)
  const groups = profile.data
    ? [
        ...(remote.data ?? []).map((g) => ({ title: g.title, hits: g.hits.map((h) => ({ key: h.key, text: h.text, to: h.to, also: [h.detail] })) })),
        ...search(profile.data, query),
      ]
    : []

  return (
    <>
      <PageHeader title="Search results" />
      <Field
        label="Search"
        type="search"
        value={query}
        onChange={(event) => setParams({ q: event.target.value }, { replace: true })}
      />
      {profile.error ? (
        <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
      ) : !profile.data ? (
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
                      <Link to={hit.to} className="inline-flex min-h-11 items-center text-accent">
                        {hit.text}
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
          {query.trim() ? 'Nothing matches.' : 'Type a programme, task, file name, subject, test or project.'}
        </p>
      )}
    </>
  )
}
