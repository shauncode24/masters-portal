// Work experience and projects, which share a shape.
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Documents } from '../../components/profile/Documents'
import { Form, grid, TextArea, useDraft } from '../../components/form'
import { Split } from '../../components/layout'
import { Button, Card, Field } from '../../components/ui'
import { api, call } from '../../lib/api'
import { asInput, text, useProfileChange, type Experience, type Profile } from '../../lib/profile'

type Kind = Experience['kind']

function Entry({
  profile,
  kind,
  item,
  onDone,
}: {
  profile: Profile
  kind: Kind
  item?: Experience
  onDone?: () => void
}) {
  const form = useDraft({
    title: text(item?.title),
    organisation: text(item?.organisation),
    role: text(item?.role),
    start_date: text(item?.start_date),
    end_date: text(item?.end_date),
    description: text(item?.description),
    outcomes: text(item?.outcomes),
    links: (item?.links ?? []).join('\n'),
  })
  const body = () =>
    asInput({
      ...form.draft,
      kind,
      links: form.draft.links.split(/\s+/).filter(Boolean),
    })
  const save = useProfileChange(() =>
    call(
      item
        ? api.PUT('/api/profile/experience/{item_id}', {
            params: { path: { item_id: item.id } },
            body: body(),
          })
        : api.POST('/api/profile/experience', { body: body() }),
    ),
  )
  const remove = useProfileChange(() =>
    call(
      api.DELETE('/api/profile/experience/{item_id}', { params: { path: { item_id: item!.id } } }),
    ),
  )
  const field = (name: keyof typeof form.draft, label: string, props = {}) => (
    <Field
      label={label}
      value={form.draft[name]}
      onChange={(event) => form.set({ [name]: event.target.value })}
      {...props}
    />
  )
  const area = (name: 'description' | 'outcomes' | 'links', label: string) => (
    <TextArea
      label={label}
      value={form.draft[name]}
      onChange={(event) => form.set({ [name]: event.target.value })}
    />
  )

  return (
    <Card title={item?.title ?? (kind === 'project' ? 'New project' : 'New experience')}>
      <Form
        draft={form}
        onSave={() =>
          save.mutate(undefined, {
            onSuccess: () => {
              form.accept()
              onDone?.()
            },
          })
        }
        saving={save.isPending}
        saved={save.isSuccess}
        error={save.error ?? remove.error}
        actions={
          <Button
            variant="secondary"
            busy={remove.isPending}
            onClick={() => {
              if (!item) return onDone?.()
              if (window.confirm(`Delete "${item.title}"? Its files move to "other".`))
                remove.mutate()
            }}
          >
            {item ? 'Delete' : 'Cancel'}
          </Button>
        }
      >
        <div className={grid}>
          {field('title', 'Title', { required: true })}
          {field('organisation', kind === 'project' ? 'Made for' : 'Organisation')}
          {field('role', 'Your role')}
          {field('start_date', 'From', { type: 'date' })}
          {field('end_date', 'To', { type: 'date' })}
        </div>
        {area('description', 'What you did')}
        {area('outcomes', 'Outcomes')}
        {area('links', 'Links (GitHub, portfolio), one per line, starting with https://')}
        {item && item.links.length > 0 && (
          <ul className="space-y-1 text-sm">
            {item.links.map((link) => (
              <li key={link}>
                <a href={link} target="_blank" rel="noreferrer" className="break-all text-accent">
                  {link}
                </a>
              </li>
            ))}
          </ul>
        )}
      </Form>
      {item && <Documents profile={profile} slot={`experience:${item.id}`} title="Attachments" />}
    </Card>
  )
}

function Projects({ profile, items }: { profile: Profile; items: Experience[] }) {
  const [editing, setEditing] = useState<string | null>(null)

  return (
    <div className="@container space-y-6">
      {items.length > 0 && (
        <ul className="grid gap-6 @xl:grid-cols-2 @3xl:grid-cols-3">
          {items.map((item) => (
            <li key={item.id} className="grid">
              <Card title={item.title}>
                <p className="line-clamp-3 text-sm text-text-muted">
                  {item.description || item.role || 'No description yet.'}
                </p>
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  {item.links.map((link) => (
                    <a
                      key={link}
                      href={link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center font-medium text-accent"
                    >
                      {link.includes('github.com') ? 'GitHub' : new URL(link).hostname}
                    </a>
                  ))}
                  <Button
                    variant="secondary"
                    aria-expanded={editing === item.id}
                    aria-label={`Edit ${item.title}`}
                    onClick={() => setEditing(editing === item.id ? null : item.id)}
                  >
                    Edit
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {/* All stay mounted, so typing survives closing one. */}
      {items.map((item) => (
        <div key={item.id} hidden={editing !== item.id}>
          <Entry profile={profile} kind="project" item={item} />
        </div>
      ))}
      {editing === 'new' ? (
        <Entry profile={profile} kind="project" onDone={() => setEditing(null)} />
      ) : (
        <Button className="w-full" onClick={() => setEditing('new')}>
          <Plus aria-hidden className="size-4" />
          Add project
        </Button>
      )}
    </div>
  )
}

export function ExperienceSection({ profile, kind }: { profile: Profile; kind: Kind }) {
  const [adding, setAdding] = useState(false)
  const items = profile.experiences.filter((e) => e.kind === kind)

  if (kind === 'project') return <Projects profile={profile} items={items} />

  return (
    <Split
      aside={
        <Card title="Add experience">
          <p className="text-sm text-text-muted">
            Add the role first, then attach a certificate to it (optional).
          </p>
          <Button disabled={adding} onClick={() => setAdding(true)}>
            <Plus aria-hidden className="size-4" />
            Add role
          </Button>
        </Card>
      }
    >
      {adding && <Entry profile={profile} kind={kind} onDone={() => setAdding(false)} />}
      {items.map((item) => (
        <Entry key={item.id} profile={profile} kind={kind} item={item} />
      ))}
      {!adding && !items.length && (
        <Card>
          <p className="text-sm text-text-muted">No experience added yet.</p>
        </Card>
      )}
    </Split>
  )
}
