// A suggestion from the AI: Approve or Dismiss, or edit it first. Nothing is saved before Approve.
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Field, Button, Notice } from '../../components/ui'
import { Select } from '../../components/form'
import { COMPACT, Pill } from '../../components/layout'
import { api, call } from '../../lib/api'
import { timezone, type Proposal } from '../../lib/copilot'
import { countryName, TERMS, termName } from '../../lib/countries'
import { CATEGORIES, formatDay, useAction, useProgrammes } from '../../lib/planner'
import { asInput, text } from '../../lib/profile'
import { normalizeUrl } from '../../lib/url'

export function ProposalCard({ card }: { card: Proposal }) {
  return card.programme ? <ProgrammeCard card={card} /> : <OtherCard card={card} />
}

const KIND_NAMES: Record<string, string> = { cgpa: 'Grade', test: 'Test score', subject_area: 'Subject background', document: 'Document', other: 'Other' }

/** The short form of a suggestion. */
function Summary({ kicker, title, detail, edit, approve, dismiss, error, approveLabel = 'Approve' }: {
  approveLabel?: string
  kicker: string
  title: string
  detail: ReactNode
  edit: () => void
  approve: { run: () => void; busy: boolean }
  dismiss: { run: () => void; busy: boolean }
  error: Error | null
}) {
  return (
    <article aria-label={title} className="space-y-1.5 rounded-xl border border-border bg-surface p-3">
      <p className="text-xs text-text-muted">{kicker}</p>
      <h3 className="text-[13px] font-semibold break-words">{title}</h3>
      <p className="text-xs break-words text-text-muted">{detail}</p>
      <div className="flex flex-wrap items-center gap-2 pt-1.5">
        <Button size="sm" busy={approve.busy} onClick={approve.run}>{approveLabel}</Button>
        <Button variant="secondary" size="sm" busy={dismiss.busy} onClick={dismiss.run}>Dismiss</Button>
        <Button variant="tertiary" size="sm" onClick={edit}>Edit</Button>
      </div>
      {error && <Notice tone="danger">{error.message}</Notice>}
    </article>
  )
}

/** A university and programme read from what was typed; saved only on "Approve". */
function ProgrammeCard({ card }: { card: Proposal }) {
  const found = card.programme!
  const [draft, setDraft] = useState({
    university_name: found.university_name,
    name: text(found.name),
    degree: text(found.degree),
    city: text(found.city),
    intake_term: text(found.intake_term),
    intake_year: text(found.intake_year),
    deadline: text(found.deadline),
    tuition_amount: text(found.tuition_amount),
    tuition_period: text(found.tuition_period),
    fee_amount: text(found.fee_amount),
    official_url: text(found.official_url),
  })
  const field = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value })),
  })
  const path = { proposal_id: card.id }
  const add = useAction(() => {
    const body = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim() || null]))
    const address = draft.official_url.trim()
    if (address) body.official_url = normalizeUrl(address) ?? address
    return call(api.POST('/api/copilot/proposals/{proposal_id}/add', { params: { path }, body: asInput(body) }))
  })
  const dismiss = useAction(() => call(api.POST('/api/copilot/proposals/{proposal_id}/dismiss', { params: { path } })))
  const status = add.data ? 'added' : dismiss.data ? 'dismissed' : card.status
  const money = found.country === 'de' ? 'EUR' : 'USD'
  // A card missing a required value opens straight as a form.
  const [editing, setEditing] = useState(!found.university_name || !found.name)

  if (status !== 'open') {
    const id = add.data?.programme_id ?? card.programme_id
    const label = `${draft.university_name}${draft.name ? ` · ${draft.name}` : ''}`
    return (
      <p className="col-span-full flex items-center gap-2 text-xs text-text-muted">
        <Pill tone={status === 'added' ? 'success' : 'neutral'}>{status === 'added' ? 'Added' : 'Not added'}</Pill>
        {status === 'added' && id ? (
          <Link to={`/universities/${id}`} className="min-w-0 truncate font-medium text-accent">{label}</Link>
        ) : (
          <span className="min-w-0 truncate">{label}</span>
        )}
      </p>
    )
  }

  if (!editing) {
    const intake = draft.intake_term && draft.intake_year ? `${termName(draft.intake_term as (typeof TERMS)[number])} ${draft.intake_year}` : null
    return (
      <Summary
        kicker={`Add programme (${countryName(found.country)}) · check against the official page`}
        title={`${draft.university_name} · ${draft.name}`}
        detail={[
          draft.degree,
          draft.city,
          intake,
          draft.deadline && `Deadline ${formatDay(draft.deadline)}`,
          draft.fee_amount && `Fee ${money} ${draft.fee_amount}`,
          draft.tuition_amount && `Tuition ${money} ${draft.tuition_amount}${draft.tuition_period ? ` (${draft.tuition_period})` : ''}`,
          draft.official_url,
        ].filter(Boolean).join(' · ')}
        edit={() => setEditing(true)}
        approve={{ run: () => add.mutate(undefined), busy: add.isPending }}
        dismiss={{ run: () => dismiss.mutate(undefined), busy: dismiss.isPending }}
        error={add.error ?? dismiss.error}
      />
    )
  }

  return (
    <form
      aria-label="Suggested programme"
      className={`col-span-full space-y-3 rounded-xl border border-border bg-surface p-3 ${COMPACT}`}
      onSubmit={(event) => {
        event.preventDefault()
        add.mutate(undefined)
      }}
    >
      <p className="text-xs font-medium text-text-muted">
        Add this programme? ({countryName(found.country)}) Check each field against the official page.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="University" required maxLength={200} {...field('university_name')} />
        <Field label="Programme" required maxLength={200} {...field('name')} />
        <Field label="Degree" maxLength={200} {...field('degree')} />
        <Field label="City" maxLength={200} {...field('city')} />
        <Select label="Intake" {...field('intake_term')}>
          <option value="">Not set</option>
          {TERMS.map((term) => (
            <option key={term} value={term}>{termName(term)}</option>
          ))}
        </Select>
        <Field label="Intake year" type="number" min={2024} max={2040} {...field('intake_year')} />
        <Field label="Application deadline" type="date" {...field('deadline')} />
        <Field label={`Application fee (${money})`} inputMode="decimal" {...field('fee_amount')} />
        <Field label={`Tuition (${money})`} inputMode="decimal" {...field('tuition_amount')} />
        <Select label="Tuition is per" {...field('tuition_period')}>
          <option value="">Not set</option>
          <option value="year">Year</option>
          <option value="semester">Semester</option>
          <option value="total">Whole programme</option>
        </Select>
      </div>
      <Field label="Official page" maxLength={500} {...field('official_url')} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" busy={add.isPending}>Approve</Button>
        <Button variant="secondary" size="sm" busy={dismiss.isPending} onClick={() => dismiss.mutate(undefined)}>
          Dismiss
        </Button>
      </div>
      {(add.error ?? dismiss.error) && <Notice tone="danger">{(add.error ?? dismiss.error)!.message}</Notice>}
    </form>
  )
}

function OtherCard({ card }: { card: Proposal }) {
  const programmes = useProgrammes()
  const task = card.task
  const found = card.requirement
  const [draft, setDraft] = useState({
    title: task?.title ?? '',
    due_date: task?.due_date ?? '',
    priority: task?.priority ?? 'normal',
    category: task?.category ?? 'other',
    programme_id: card.programme_id ?? '',
    kind: found?.kind ?? 'other',
    label: found?.label ?? '',
    min_value: found?.min_value ?? '',
    test_name: found?.test_name ?? '',
  })
  const field = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value })),
  })
  const path = { proposal_id: card.id }
  const add = useAction(() =>
    call(
      api.POST('/api/copilot/proposals/{proposal_id}/add', {
        params: { path },
        body: asInput(
          task
            ? {
                title: draft.title,
                due_date: draft.due_date || null,
                priority: draft.priority,
                category: draft.category,
                programme_id: draft.programme_id || null,
                timezone: timezone(),
              }
            : { kind: draft.kind, label: draft.label, min_value: draft.min_value || null, test_name: draft.test_name || null },
        ),
      }),
    ),
  )
  const dismiss = useAction(() => call(api.POST('/api/copilot/proposals/{proposal_id}/dismiss', { params: { path } })))
  const status = add.data ? 'added' : dismiss.data ? 'dismissed' : card.status
  const [editing, setEditing] = useState(task ? !task.title || !task.due_date : !found?.label)

  if (status !== 'open') {
    return (
      <p className="col-span-full flex items-center gap-2 text-xs text-text-muted">
        <Pill tone={status === 'added' ? 'success' : 'neutral'}>{status === 'added' ? 'Added' : 'Dismissed'}</Pill>
        <span className="min-w-0 truncate">{task ? draft.title : draft.label}</span>
      </p>
    )
  }

  if (!editing) {
    const about = programmes.data?.programmes.find((p) => p.id === draft.programme_id)
    return (
      <Summary
        kicker={task ? 'Proposed task' : `Suggested requirement · ${KIND_NAMES[draft.kind] ?? 'Other'}`}
        title={task ? `Add task: ${draft.title}` : `Add requirement: ${draft.label}`}
        detail={
          task
            ? [draft.due_date && `Due ${formatDay(draft.due_date)}`, about && `${about.university.name} · ${about.name}`].filter(Boolean).join(' · ')
            : <>“{found?.quote}”<span className="mt-1 block">Source: {found?.source_url ? <a href={found.source_url} target="_blank" rel="noreferrer" className="text-accent">{found.source_url}</a> : 'the text you pasted'}</span></>
        }
        approveLabel={task ? 'Approve' : 'Add'}
        edit={() => setEditing(true)}
        approve={{ run: () => add.mutate(undefined), busy: add.isPending }}
        dismiss={{ run: () => dismiss.mutate(undefined), busy: dismiss.isPending }}
        error={add.error ?? dismiss.error}
      />
    )
  }

  return (
    <form
      aria-label={task ? 'Suggested task' : 'Suggested requirement'}
      className={`col-span-full space-y-3 rounded-xl border border-border bg-surface p-3 ${COMPACT}`}
      onSubmit={(event) => {
        event.preventDefault()
        add.mutate(undefined)
      }}
    >
      <p className="text-xs font-medium text-text-muted">{task ? 'Suggested task' : 'Suggested requirement (AI)'}</p>
      {task ? (
        <>
          <Field label="Task" required maxLength={200} {...field('title')} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date" type="date" required {...field('due_date')} />
            <Select label="Priority" {...field('priority')}>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </Select>
            <Select label="Category" {...field('category')}>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </Select>
            <Select label="Programme" {...field('programme_id')}>
              <option value="">None</option>
              {programmes.data?.programmes.map((p) => (
                <option key={p.id} value={p.id}>{`${p.university.name} · ${p.name}`}</option>
              ))}
            </Select>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select label="Kind" {...field('kind')}>
              <option value="cgpa">Minimum grade</option>
              <option value="test">Test</option>
              <option value="other">Other</option>
            </Select>
            <Field label="Requirement" required maxLength={200} {...field('label')} />
            <Field label="Minimum (if any)" inputMode="decimal" {...field('min_value')} />
            {draft.kind === 'test' && <Field label="Test" maxLength={200} {...field('test_name')} />}
          </div>
          <blockquote className="border-l-2 border-border-strong pl-3 text-xs text-text-muted">“{found?.quote}”</blockquote>
          <p className="text-xs break-all text-text-muted">Source: {found?.source_url ?? 'the text you pasted'}</p>
        </>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" busy={add.isPending}>{task ? 'Approve' : 'Add'}</Button>
        <Button variant="secondary" size="sm" busy={dismiss.isPending} onClick={() => dismiss.mutate(undefined)}>
          Dismiss
        </Button>
      </div>
      {(add.error ?? dismiss.error) && <Notice tone="danger">{(add.error ?? dismiss.error)!.message}</Notice>}
    </form>
  )
}
