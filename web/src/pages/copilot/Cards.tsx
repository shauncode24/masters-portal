// A suggestion from the AI: edit it, then Add or Dismiss. Nothing is saved before Add.
import { useState } from 'react'
import { Link } from 'react-router'
import { Field, Button, Notice } from '../../components/ui'
import { Select } from '../../components/form'
import { COMPACT, Pill } from '../../components/layout'
import { api, call } from '../../lib/api'
import { timezone, type Proposal } from '../../lib/copilot'
import { countryName, TERMS, termName } from '../../lib/countries'
import { CATEGORIES, useAction, useProgrammes } from '../../lib/planner'
import { asInput, text } from '../../lib/profile'
import { normalizeUrl } from '../../lib/url'

const small = 'min-h-9 px-3 text-[13px]'

export function ProposalCard({ card }: { card: Proposal }) {
  return card.programme ? <ProgrammeCard card={card} /> : <OtherCard card={card} />
}

/** A university and programme read from what was typed; saved only on "Yes". */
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

  if (status !== 'open') {
    const id = add.data?.programme_id ?? card.programme_id
    const label = `${draft.university_name}${draft.name ? ` · ${draft.name}` : ''}`
    return (
      <p className="flex items-center gap-2 text-xs text-text-muted">
        <Pill tone={status === 'added' ? 'success' : 'neutral'}>{status === 'added' ? 'Added' : 'Not added'}</Pill>
        {status === 'added' && id ? (
          <Link to={`/universities/${id}`} className="min-w-0 truncate font-medium text-accent">{label}</Link>
        ) : (
          <span className="min-w-0 truncate">{label}</span>
        )}
      </p>
    )
  }

  return (
    <form
      aria-label="Suggested programme"
      className={`space-y-3 rounded-xl border border-border bg-surface-muted p-3 ${COMPACT}`}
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
        <Button type="submit" className={small} busy={add.isPending}>Yes, add it</Button>
        <Button variant="secondary" className={small} busy={dismiss.isPending} onClick={() => dismiss.mutate(undefined)}>
          No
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

  if (status !== 'open') {
    return (
      <p className="flex items-center gap-2 text-xs text-text-muted">
        <Pill tone={status === 'added' ? 'success' : 'neutral'}>{status === 'added' ? 'Added' : 'Dismissed'}</Pill>
        <span className="min-w-0 truncate">{task ? draft.title : draft.label}</span>
      </p>
    )
  }

  return (
    <form
      aria-label={task ? 'Suggested task' : 'Suggested requirement'}
      className={`space-y-3 rounded-xl border border-border bg-surface-muted p-3 ${COMPACT}`}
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
        </>
      )}
      <div className="flex gap-2">
        <Button type="submit" className={small} busy={add.isPending}>Add</Button>
        <Button variant="secondary" className={small} busy={dismiss.isPending} onClick={() => dismiss.mutate(undefined)}>
          Dismiss
        </Button>
      </div>
      {(add.error ?? dismiss.error) && <Notice tone="danger">{(add.error ?? dismiss.error)!.message}</Notice>}
    </form>
  )
}
