import { ExternalLink } from 'lucide-react'
import { type FormEvent } from 'react'
import { Link } from 'react-router'
import { Select, TextArea } from '../../../components/form'
import { Field, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput, useProfile } from '../../../lib/profile'
import { useSyllabus } from '../../../lib/syllabus'
import { FIT_KINDS, useProgrammeChange, type FitItem } from '../../../lib/planner'
import { Adder, Block, empty, Facts, FormActions, InlineSelect, Remove, useFieldState, type Detail } from './shared'

const THESIS = { thesis: 'Thesis', project: 'Project', either: 'Thesis or project', none: 'Neither' } as const
const INTERNSHIP = { required: 'Required', optional: 'Possible', none: 'Not offered' } as const
const INTEREST = [
  { value: 'high', label: 'Very interested' },
  { value: 'medium', label: 'Interested' },
  { value: 'low', label: 'Maybe' },
] as const

function Items({ p }: { p: Detail }) {
  const change = useProgrammeChange(({ id, body }: { id: string; body: Partial<FitItem> }) =>
    call(api.PATCH('/api/fit/{item_id}', { params: { path: { item_id: id } }, body: asInput(body) })),
  )
  const remove = useProgrammeChange((id: string) => call(api.DELETE('/api/fit/{item_id}', { params: { path: { item_id: id } } })))
  const add = useProgrammeChange((body: Record<string, string>) =>
    call(api.POST('/api/programmes/{programme_id}/fit', { params: { path: { programme_id: p.id } }, body: asInput(body) })),
  )
  const { draft, field, reset } = useFieldState({ kind: 'core_course', name: '', detail: '', url: '', interest: '', course_id: '', section_id: '' })
  const profile = useProfile()
  const syllabus = useSyllabus()
  const courses = (profile.data?.semesters ?? []).flatMap((s) => s.courses.map((c) => ({ id: c.id, label: [c.code, c.name].filter(Boolean).join(' · ') || 'Unnamed subject' })))
  const sections = (syllabus.data?.sections ?? []).map((s) => ({ id: s.id, label: [s.code, s.title].filter(Boolean).join(' · ') || 'Section' }))
  return (
    <Block
      title="Courses, groups and people"
      intro="Add what attracted you: the courses you would take, research groups, labs and professors whose work matches yours. These are what your statement of purpose and emails to professors draw on."
    >
      {p.fit_items.length ? (
        <div className="space-y-4">
          {FIT_KINDS.map((kind) => {
            const rows = p.fit_items.filter((i) => i.kind === kind.value)
            if (!rows.length) return null
            return (
              <div key={kind.value} className="space-y-1">
                <h3 className="text-xs font-medium text-text-muted">{kind.label}</h3>
                <ul className="space-y-2">
                  {rows.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border p-3">
                      <div className="min-w-0 flex-1 basis-full sm:basis-0">
                        <p className="text-compact font-medium">
                          {i.name}
                          {i.url && (
                            <a href={i.url} target="_blank" rel="noreferrer" aria-label={`Open ${i.name}`} title={`Open ${i.name}`} className="ml-2 inline-block align-middle text-accent">
                              <ExternalLink aria-hidden className="size-3" />
                            </a>
                          )}
                        </p>
                        {i.detail && <p className="whitespace-pre-wrap text-xs text-text-muted">{i.detail}</p>}
                        {(i.course_label || i.section_title) && (
                          <p className="text-xs text-text-muted">
                            Linked to {[i.course_label && `your course ${i.course_label}`, i.section_title && `syllabus section ${i.section_title}`].filter(Boolean).join(' and ')}
                          </p>
                        )}
                      </div>
                      <span className="[&_select]:w-40">
                      <InlineSelect
                        label={`Interest in ${i.name}`}
                        value={i.interest ?? ('' as 'low')}
                        options={[{ value: '' as 'low', label: 'Interest…' }, ...INTEREST]}
                        onChange={(interest) => change.mutate({ id: i.id, body: { interest: interest || null } })}
                      />
                      </span>
                      <span className="ml-auto"><Remove label={`Remove ${i.name}`} onConfirm={() => remove.mutate(i.id)} /></span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </div>
      ) : (
        empty('Nothing added yet.')
      )}
      {(change.error || remove.error) && <Notice tone="danger">{(change.error ?? remove.error)!.message}</Notice>}
      <Adder label="Add a course, group, lab or professor">
        {(close) => (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              add.mutate(draft, { onSuccess: () => { reset(); close() } })
            }}
          >
            <Select label="What is it" {...field('kind')}>
              {FIT_KINDS.map((k) => <option key={k.value} value={k.value}>{k.one}</option>)}
            </Select>
            <Select label="Your interest" {...field('interest')}>
              <option value="">Not decided</option>
              {INTEREST.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}
            </Select>
            <div className="sm:col-span-2"><Field label="Name" required placeholder="Prof. Weiss, Advanced Machine Learning" {...field('name')} /></div>
            <div className="sm:col-span-2"><TextArea label="Why it matters to you" placeholder="Research area, a paper you read, how it links to your project" {...field('detail')} /></div>
            <div className="sm:col-span-2"><UrlField label="Link" {...field('url')} /></div>
            {courses.length > 0 && (
              <Select label="A course you took that relates to it" {...field('course_id')}>
                <option value="">None</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </Select>
            )}
            {sections.length > 0 && (
              <Select label="A syllabus section that relates to it" {...field('section_id')}>
                <option value="">None</option>
                {sections.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </Select>
            )}
            <FormActions busy={add.isPending} error={add.error} label="Add" onCancel={close} />
          </form>
        )}
      </Adder>
    </Block>
  )
}

export function FitTab({ p }: { p: Detail }) {
  return (
    <div className="space-y-6">
      <Block
        title="Thesis and internship"
        aside={<Link to={`/universities/${p.id}/edit`} className="text-accent">Edit</Link>}
      >
        <Facts
          rows={[
            ['Thesis or project', p.thesis_requirement ? THESIS[p.thesis_requirement] : 'Not checked yet'],
            ['Internship', p.internship_option ? INTERNSHIP[p.internship_option] : 'Not checked yet'],
          ]}
        />
        {[
          ['Thesis', p.thesis_note],
          ['Internship', p.internship_note],
          ['Why it fits', p.fit_note],
        ].map(([title, text]) =>
          text ? (
            <div key={title} className="space-y-0.5 text-compact">
              <p className="text-text-muted">{title}</p>
              <p className="whitespace-pre-wrap">{text}</p>
            </div>
          ) : null,
        )}
      </Block>
      <Items p={p} />
    </div>
  )
}
