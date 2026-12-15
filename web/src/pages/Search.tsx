// Finds words in the records already loaded for this account.
import { Link, useSearchParams } from 'react-router'
import { PageHeader, Row, Rows } from '../components/layout'
import { Card, ErrorState, Field, Loading } from '../components/ui'
import { useProgrammes, useTasks } from '../lib/planner'
import { useProfile, type Profile } from '../lib/profile'
import { sectionOf } from './profile/slots'

interface Item {
  key: string
  text: string | null
  to: string
  also?: (string | null | undefined)[]
}

interface Planner {
  programmes: { id: string; name: string; university: string; discipline: string | null }[]
  tasks: { id: string; title: string; notes: string | null }[]
}

function search(profile: Profile, query: string, planner: Planner) {
  const wanted = query.trim().toLowerCase()
  const match = (items: Item[]) =>
    wanted
      ? items.filter((item) =>
          [item.text, ...(item.also ?? [])].some((value) => value?.toLowerCase().includes(wanted)),
        )
      : []

  const groups = [
    {
      title: 'Universities and programmes',
      hits: match(
        planner.programmes.map((p) => ({
          key: p.id,
          text: `${p.name} · ${p.university}`,
          also: [p.discipline],
          to: `/universities/${p.id}`,
        })),
      ),
    },
    {
      title: 'Tasks',
      hits: match(planner.tasks.map((t) => ({ key: t.id, text: t.title, also: [t.notes], to: '/calendar' }))),
    },
    {
      title: 'Documents',
      hits: match(
        profile.documents
          .filter((d) => !d.superseded)
          .map((d) => ({
            key: d.id,
            text: d.filename,
            also: [d.title],
            to: `/profile/${sectionOf(d.slot)}`,
          })),
      ),
    },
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
  const programmes = useProgrammes()
  const tasks = useTasks()
  const planner: Planner = {
    programmes: (programmes.data?.programmes ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      university: p.university.name,
      discipline: p.discipline,
    })),
    tasks: tasks.data ?? [],
  }
  const groups = profile.data ? search(profile.data, query, planner) : []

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
