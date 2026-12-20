// Work experience and projects, which share a shape: a list, with an editor under each entry.
import { ExternalLink, GitBranch } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Documents } from '../../components/profile/Documents'
import { normalizeUrl } from '../../lib/url'
import { Form, useDraft } from '../../components/form'
import { AddButton, Panel, RowField, RowSelect, RowText } from '../../components/rows'
import { Button, EmptyState } from '../../components/ui'
import { api, call } from '../../lib/api'
import { asInput, text, useProfileChange, type Experience, type Profile } from '../../lib/profile'

type Kind = Experience['kind']

// The same choices as the setup wizard.
const JOB_TYPES = [
  { value: 'job', label: 'Job' },
  { value: 'internship', label: 'Internship' },
]
const typeName = (value: string | null | undefined) =>
  JOB_TYPES.find((t) => t.value === value)?.label ?? null

const month = (iso: string | null | undefined) => {
  if (!iso) return null
  const [y, m] = iso.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', {
    month: 'short',
    year: 'numeric',
  })
}

const period = (item: Experience) => {
  const from = month(item.start_date)
  const to = month(item.end_date) ?? (from ? 'now' : null)
  return [from, to].filter(Boolean).join(' – ') || 'No dates'
}

function Editor({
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
    employment_type: item?.employment_type ?? '',
    organisation: text(item?.organisation),
    role: text(item?.role),
    start_date: text(item?.start_date),
    end_date: text(item?.end_date),
    description: text(item?.description),
    outcomes: text(item?.outcomes),
    readme: text(item?.readme),
    links: (item?.links ?? []).join('\n'),
  })
  const body = () =>
    asInput({
      ...form.draft,
      kind,
      employment_type: kind === 'project' ? '' : form.draft.employment_type,
      links: form.draft.links.split(/\s+/).filter(Boolean).map((link) => normalizeUrl(link) ?? link),
    })
  // The same checks as the setup wizard, before anything is sent.
  function validate() {
    const { draft } = form
    if (kind === 'experience' && !draft.employment_type) {
      throw new Error('Choose whether this is a job or an internship.')
    }
    if (kind === 'project' && !draft.description.trim()) {
      throw new Error('Add a short description of the project.')
    }
    for (const link of draft.links.split(/\s+/).filter(Boolean)) {
      if (normalizeUrl(link) === null) {
        throw new Error(`"${link}" does not look like a web address. Use something like github.com/you/project.`)
      }
    }
    if (draft.start_date && draft.end_date && draft.end_date < draft.start_date) {
      throw new Error('The end date is before the start date.')
    }
  }
  const save = useProfileChange(() => {
    validate()
    return call(
      item
        ? api.PUT('/api/profile/experience/{item_id}', {
            params: { path: { item_id: item.id } },
            body: body(),
          })
        : api.POST('/api/profile/experience', { body: body() }),
    )
  })
  const remove = useProfileChange(() =>
    call(
      api.DELETE('/api/profile/experience/{item_id}', {
        params: { path: { item_id: item!.id } },
      }),
    ),
  )
  const field = (name: keyof typeof form.draft, label: string, props = {}) => (
    <RowField
      label={label}
      value={form.draft[name]}
      onChange={(event) => form.set({ [name]: event.target.value })}
      {...props}
    />
  )
  const area = (
    name: 'description' | 'outcomes' | 'readme' | 'links',
    label: string,
    hint?: ReactNode,
  ) => (
    <RowText
      label={label}
      hint={hint}
      value={form.draft[name]}
      onChange={(event) => form.set({ [name]: event.target.value })}
    />
  )

  return (
    <div className="space-y-3 px-1 pt-2 pb-3">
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
            size="sm"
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
        <div className="border-t border-border">
          {kind === 'experience' && (
            <RowSelect
              label="Type"
              required
              value={form.draft.employment_type}
              onChange={(event) => form.set({ employment_type: event.target.value })}
            >
              <option value="">Job or internship</option>
              {JOB_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </RowSelect>
          )}
          {field('title', 'Title', { required: true })}
          {field('organisation', kind === 'project' ? 'Made for' : 'Organisation')}
          {field('role', 'Your role')}
          {field('start_date', 'From', { type: 'date' })}
          {field('end_date', 'To', { type: 'date' })}
          {area('description', 'What you did')}
          {area('outcomes', 'Outcomes')}
          {kind === 'project' &&
            area(
              'readme',
              'README (optional)',
              <label className="cursor-pointer font-medium text-accent">
                Add a README file
                <input
                  type="file"
                  hidden
                  accept=".md,.markdown,.txt,text/markdown,text/plain"
                  onChange={(event) => {
                    const chosen = event.target.files?.[0]
                    event.target.value = ''
                    if (chosen) void chosen.text().then((t) => form.set({ readme: t.slice(0, 4000) }))
                  }}
                />
              </label>,
            )}
          {area('links', 'Links', 'One per line, such as github.com/you/project')}
        </div>
      </Form>
      {item && <Documents profile={profile} slot={`experience:${item.id}`} title="Attachments" />}
    </div>
  )
}

function Links({ links }: { links: string[] }) {
  if (!links.length) return null
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-compact">
      {links.map((link) => {
        const github = link.includes('github.com')
        const Icon = github ? GitBranch : ExternalLink
        let label = link
        try {
          label = github ? link.replace(/^https?:\/\//, '') : new URL(link).hostname
        } catch {
          // Shown as typed.
        }
        return (
          <li key={link}>
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 font-medium text-accent"
            >
              <Icon aria-hidden className="size-4" />
              {label}
            </a>
          </li>
        )
      })}
    </ul>
  )
}

export function ExperienceSection({ profile, kind }: { profile: Profile; kind: Kind }) {
  const [editing, setEditing] = useState<string | null>(null)
  const items = profile.experiences.filter((e) => e.kind === kind)
  const project = kind === 'project'

  return (
    <Panel
      title={project ? 'Projects' : 'Experience'}
      note={
        project ? 'Things you built, researched or led.' : 'Jobs, internships and teaching roles.'
      }
    >
      <div className="space-y-3 py-1">
        {!items.length && editing !== 'new' && (
          <EmptyState compact>
            {project ? 'No projects added yet. Add the ones you want on applications.' : 'No experience added yet. Add jobs and internships.'}
          </EmptyState>
        )}
        <ul className={items.length ? 'border-t border-border' : ''}>
          {items.map((item) => (
            <li key={item.id} className="border-b border-border py-3">
              <div className="grid gap-1 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:gap-6">
                <p className="text-compact text-text-muted">{period(item)}</p>
                <div className="min-w-0 space-y-1">
                  <h2 className="text-base font-medium">
                    {item.title}{' '}
                    {(item.organisation || item.role || item.employment_type) && (
                      <span className="text-compact font-normal text-text-muted">
                        {[typeName(item.employment_type), item.organisation, item.role]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </h2>
                  {item.description && <p className="text-compact">{item.description}</p>}
                  {item.outcomes && <p className="text-compact text-text-muted">{item.outcomes}</p>}
                  <Links links={item.links} />
                </div>
                <button
                  type="button"
                  aria-expanded={editing === item.id}
                  aria-label={`Edit ${item.title}`}
                  onClick={() => setEditing(editing === item.id ? null : item.id)}
                  className="inline-flex min-h-9 items-center self-start rounded-md px-2 text-compact font-medium text-text-muted hover:text-text"
                >
                  {editing === item.id ? 'Close' : 'Edit'}
                </button>
              </div>
              {/* Stays mounted, so typing survives closing it. */}
              <div hidden={editing !== item.id} className="pt-3">
                <Editor profile={profile} kind={kind} item={item} />
              </div>
            </li>
          ))}
        </ul>
        {editing === 'new' ? (
          <Editor profile={profile} kind={kind} onDone={() => setEditing(null)} />
        ) : (
          <AddButton onClick={() => setEditing('new')}>
            {project ? 'Add project' : 'Add role'}
          </AddButton>
        )}
      </div>
    </Panel>
  )
}
