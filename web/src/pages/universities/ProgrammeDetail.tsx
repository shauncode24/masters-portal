import { ExternalLink, Flag, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Select, TextArea } from '../../components/form'
import { headButton, PageHead, Pill } from '../../components/layout'
import { EligibilityBar, StatusPill, VerdictLabel } from '../../components/planner'
import { TaskSheet } from '../../components/TaskSheet'
import { Button, ErrorState, Field, Loading, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import { termName } from '../../lib/countries'
import { asInput } from '../../lib/profile'
import { useAreaChoices } from '../../lib/syllabus'
import {
  categoryName, DOCUMENTS, formatDay, formatMoney, periodLabel, SETTLED, STAGES, useAction,
  useProgramme, useProgrammeChange, type OfferIn, type ProgrammeDetail as Detail, type RequirementIn,
  type Task,
} from '../../lib/planner'

function Block({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-lg font-medium">{title}</h2>
        {aside && <span className="text-xs text-text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

const empty = (text: string) => <p className="border-t border-border pt-3 text-[13px] text-text-muted">{text}</p>

const SOURCE = { official: 'Official', third_party: 'Third party', ai: 'AI summary' }

// Stage and history ---------------------------------------------------------------------------

function Stage({ p }: { p: Detail }) {
  const change = useProgrammeChange((status: Detail['status']) =>
    call(api.PATCH('/api/applications/{application_id}', { params: { path: { application_id: p.application_id } }, body: { status } })),
  )
  return (
    <Block title="Stage" aside={<StatusPill status={p.status} />}>
      <div role="radiogroup" aria-label="Stage" className="flex flex-wrap gap-2">
        {STAGES.map((s) => (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={p.status === s.value}
            disabled={change.isPending}
            onClick={() => p.status !== s.value && change.mutate(s.value)}
            className={`min-h-9 rounded-lg border px-3 text-[13px] ${
              p.status === s.value ? 'border-text bg-text font-medium text-surface' : 'border-border-strong bg-surface'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>
      {change.error && <Notice tone="danger">{change.error.message}</Notice>}
      <details className="text-[13px]">
        <summary className="min-h-9 cursor-pointer py-2 text-text-muted">History ({p.history.length})</summary>
        <ul className="divide-y divide-border border-y border-border">
          {p.history.map((h) => (
            <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                {h.from_status ? `${STAGES.find((s) => s.value === h.from_status)?.label} → ` : 'Added as '}
                {STAGES.find((s) => s.value === h.to_status)?.label}
                {h.note && <span className="text-text-muted"> · {h.note}</span>}
              </span>
              <span className="text-text-muted">{formatDay(h.created_at.slice(0, 10))}</span>
            </li>
          ))}
        </ul>
      </details>
    </Block>
  )
}

// Requirements --------------------------------------------------------------------------------

function RequirementForm({ p, onDone }: { p: Detail; onDone: () => void }) {
  const [draft, setDraft] = useState({
    kind: 'test', label: '', test_name: '', min_value: '', document_slot: 'sop', subject_area: 'mathematics', source_url: '',
    source_kind: 'official', verified_on: '', evidence: '',
  })
  const field = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value })),
  })
  const add = useProgrammeChange((body: RequirementIn) =>
    call(api.POST('/api/programmes/{programme_id}/requirements', { params: { path: { programme_id: p.id } }, body })),
  )
  function submit(event: FormEvent) {
    event.preventDefault()
    const body = { ...draft, document_slot: draft.kind === 'document' ? draft.document_slot : '', subject_area: draft.kind === 'subject_area' ? draft.subject_area : '', test_name: draft.kind === 'test' ? draft.test_name : '' }
    add.mutate(asInput(body) as RequirementIn, { onSuccess: onDone })
  }
  const numeric = draft.kind === 'cgpa' || draft.kind === 'test' || draft.kind === 'subject_area'
  const areas = useAreaChoices()
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2">
      <Select label="Kind" {...field('kind')}>
        <option value="test">Test score</option>
        <option value="cgpa">Minimum CGPA</option>
        <option value="document">Document</option>
        <option value="subject_area">Subject area</option>
        <option value="other">Something else</option>
      </Select>
      <Field label="Label" required placeholder="IELTS overall 6.5" {...field('label')} />
      {draft.kind === 'test' && <Field label="Test name" placeholder="IELTS" hint="Matched with the tests in your profile." {...field('test_name')} />}
      {draft.kind === 'subject_area' && (
        <Select label="Subject area" {...field('subject_area')}>
          {(areas.data ?? []).map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
        </Select>
      )}
      {numeric && (
        <Field
          label={draft.kind === 'subject_area' ? 'Minimum credits' : 'Minimum'}
          type="number" step="any" min={0} inputMode="decimal" {...field('min_value')}
        />
      )}
      {draft.kind === 'document' && (
        <Select label="Document" {...field('document_slot')}>
          {DOCUMENTS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
        </Select>
      )}
      <Field label="Source link" type="url" inputMode="url" {...field('source_url')} />
      <Select label="Source type" {...field('source_kind')}>
        <option value="official">Official page</option>
        <option value="third_party">Third party</option>
        <option value="ai">AI summary</option>
      </Select>
      <Field label="Checked on" type="date" hint="Today if left empty." {...field('verified_on')} />
      <div className="sm:col-span-2"><TextArea label="Evidence (quote from the source)" {...field('evidence')} /></div>
      {add.error && <div className="sm:col-span-2"><Notice tone="danger">{add.error.message}</Notice></div>}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" busy={add.isPending}>Add requirement</Button>
        <Button variant="secondary" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  )
}

function Requirements({ p }: { p: Detail }) {
  const [adding, setAdding] = useState(false)
  const edit = useProgrammeChange(({ id, body }: { id: string; body: RequirementIn }) =>
    call(api.PATCH('/api/requirements/{requirement_id}', { params: { path: { requirement_id: id } }, body })),
  )
  const remove = useProgrammeChange((id: string) =>
    call(api.DELETE('/api/requirements/{requirement_id}', { params: { path: { requirement_id: id } } })),
  )
  const flag = useProgrammeChange((recheck: boolean) =>
    call(api.PATCH('/api/programmes/{programme_id}', { params: { path: { programme_id: p.id } }, body: { recheck } })),
  )
  return (
    <Block
      title="Requirements"
      aside={
        <button type="button" onClick={() => flag.mutate(!p.recheck)} className="inline-flex min-h-9 items-center gap-1 text-accent">
          <Flag aria-hidden className="size-3.5" />
          {p.recheck ? 'Clear recheck flag' : 'Flag for recheck'}
        </button>
      }
    >
      {p.recheck && <Notice tone="danger">Flagged: confirm these on the official page. Passed requirements show as “needs verification” until you clear the flag.</Notice>}
      {p.requirements.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.requirements.map((r) => (
            <li key={r.id} className="space-y-1 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="text-[13px] font-medium">{r.label}</span>
                <VerdictLabel verdict={r.verdict} />
              </div>
              <p className="text-xs text-text-muted">{r.message}</p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                <Pill tone={r.source_kind === 'official' ? 'success' : r.source_kind === 'ai' ? 'warning' : 'neutral'}>
                  {SOURCE[r.source_kind]}
                </Pill>
                <span>Checked {formatDay(r.verified_on)}</span>
                {r.source_url && (
                  <a href={r.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent">
                    Source <ExternalLink aria-hidden className="size-3" />
                  </a>
                )}
                {r.kind === 'document' && (
                  <button type="button" className="text-accent" onClick={() => edit.mutate({ id: r.id, body: { waived: !r.waived } })}>
                    {r.waived ? 'Needed after all' : 'Not needed here'}
                  </button>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${r.label}`}
                  className="ml-auto text-text-muted"
                  onClick={() => window.confirm(`Remove “${r.label}”?`) && remove.mutate(r.id)}
                >
                  <Trash2 aria-hidden className="size-4" />
                </button>
              </p>
              {r.evidence && <blockquote className="border-l-2 border-border pl-3 text-xs italic text-text-muted">{r.evidence}</blockquote>}
            </li>
          ))}
        </ul>
      ) : (
        empty('No requirements yet. Add the ones from the official page; each is compared with your profile.')
      )}
      {adding ? (
        <RequirementForm p={p} onDone={() => setAdding(false)} />
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={headButton('outline')}>
          <Plus aria-hidden className="size-4" /> Add requirement
        </button>
      )}
    </Block>
  )
}

function Checks({ p }: { p: Detail }) {
  const colour = { missing: 'danger', expired: 'warning', unreadable: 'warning', incomplete: 'warning' } as const
  const names = { missing: 'Missing', expired: 'Expired', unreadable: 'Unreadable', incomplete: 'Incomplete' }
  return (
    <Block title="Missing documents" aside={p.checks.length ? 'Not ready yet' : p.ready ? 'Ready to submit' : 'Tasks still open'}>
      {p.checks.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.checks.map((c, i) => (
            <li key={i} className="flex items-center justify-between gap-3 py-2 text-[13px]">
              <span>{c.message}</span>
              <Pill tone={colour[c.code]}>{names[c.code]}</Pill>
            </li>
          ))}
        </ul>
      ) : (
        empty(p.requirements.some((r) => r.kind !== 'other') ? 'Nothing is missing for the requirements listed.' : 'Add document and test requirements to run this check.')
      )}
      {p.checks.length > 0 && (
        <Link to="/profile/uploads" className="text-xs font-medium text-accent">Open uploads →</Link>
      )}
    </Block>
  )
}

// Tasks ---------------------------------------------------------------------------------------

function Tasks({ p }: { p: Detail }) {
  const [sheet, setSheet] = useState<{ task?: Task } | null>(null)
  const timeline = useAction((full: boolean) =>
    call(api.POST('/api/applications/{application_id}/timeline', { params: { path: { application_id: p.application_id } }, body: { full } })),
  )
  const done = useAction(({ id, done }: { id: string; done: boolean }) =>
    call(api.POST(done ? '/api/tasks/{task_id}/reopen' : '/api/tasks/{task_id}/complete', { params: { path: { task_id: id } } })),
  )
  return (
    <Block title="Tasks" aside={`${p.tasks.filter((t) => !t.done).length} open`}>
      {p.tasks.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.tasks.map((t) => (
            <li key={t.id} className="flex items-start gap-3 py-2">
              <input
                type="checkbox"
                aria-label={`Done: ${t.title}`}
                checked={t.done}
                disabled={!t.done && t.blocked_by.length > 0}
                onChange={() => done.mutate({ id: t.id, done: t.done })}
                className="mt-1 size-4 accent-accent"
              />
              <button type="button" onClick={() => setSheet({ task: t })} className="min-w-0 flex-1 text-left">
                <span className={`block text-[13px] font-medium ${t.done ? 'text-text-muted line-through' : ''}`}>{t.title}</span>
                <span className="block text-xs text-text-muted">
                  {formatDay(t.due_date)} · {categoryName(t.category)}
                  {t.blocked_by.length > 0 && !t.done && ` · waits for ${t.blocked_by.join('; ')}`}
                </span>
              </button>
              {t.priority === 'high' && !t.done && <Pill tone="warning">High</Pill>}
            </li>
          ))}
        </ul>
      ) : (
        empty('No tasks yet. Build a timeline counted back from the deadline, or add your own.')
      )}
      {(done.error || timeline.error) && <Notice tone="danger">{(done.error ?? timeline.error)!.message}</Notice>}
      {timeline.data && (
        <p role="status" className="text-xs text-text-muted">
          {timeline.data.created} added{timeline.data.skipped ? `, ${timeline.data.skipped} skipped (already there or already past)` : ''}.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!p.deadline || timeline.isPending} onClick={() => timeline.mutate(true)} className={`${headButton('outline')} disabled:opacity-50`}>
          Build timeline from deadline
        </button>
        <button type="button" disabled={!p.deadline || timeline.isPending} onClick={() => timeline.mutate(false)} className={`${headButton('outline')} disabled:opacity-50`}>
          Task for the deadline
        </button>
        <button type="button" onClick={() => setSheet({})} className={headButton('outline')}>
          <Plus aria-hidden className="size-4" /> Add task
        </button>
      </div>
      {!p.deadline && <p className="text-xs text-text-muted">Set the programme’s deadline to build a timeline.</p>}
      {sheet && <TaskSheet task={sheet.task} defaults={{ application_id: p.application_id, category: 'application' }} onClose={() => setSheet(null)} />}
    </Block>
  )
}

// Offers and application details --------------------------------------------------------------

function Offers({ p }: { p: Detail }) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ decision: 'admitted', received_on: '', conditions: '', response_deadline: '', scholarship: '' })
  const field = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value })),
  })
  const add = useProgrammeChange((body: OfferIn) =>
    call(api.POST('/api/applications/{application_id}/offers', { params: { path: { application_id: p.application_id } }, body })),
  )
  const answer = useProgrammeChange(({ id, response }: { id: string; response: OfferIn['response'] }) =>
    call(api.PATCH('/api/offers/{offer_id}', { params: { path: { offer_id: id } }, body: { response } })),
  )
  const remove = useProgrammeChange((id: string) => call(api.DELETE('/api/offers/{offer_id}', { params: { path: { offer_id: id } } })))
  const names = { admitted: 'Admitted', waitlisted: 'Waitlisted', rejected: 'Rejected' }
  return (
    <Block title="Offers">
      {p.offers.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.offers.map((o) => (
            <li key={o.id} className="space-y-2 py-3 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{names[o.decision]}{o.received_on && ` · ${formatDay(o.received_on)}`}</span>
                <Pill tone={o.response === 'accepted' ? 'success' : o.response === 'declined' ? 'neutral' : 'warning'}>
                  {o.response === 'pending' ? 'Reply pending' : o.response === 'accepted' ? 'Accepted' : 'Declined'}
                </Pill>
              </div>
              {o.conditions && <p className="text-text-muted">Conditions: {o.conditions}</p>}
              {o.scholarship && <p className="text-text-muted">Scholarship: {o.scholarship}</p>}
              {o.response_deadline && <p className="text-text-muted">Reply by {formatDay(o.response_deadline)}</p>}
              <div className="flex flex-wrap gap-2">
                {o.decision === 'admitted' && (['accepted', 'declined', 'pending'] as const).filter((r) => r !== o.response).map((r) => (
                  <Button key={r} variant="secondary" className="min-h-9 px-3 text-xs" onClick={() => answer.mutate({ id: o.id, response: r })}>
                    {r === 'accepted' ? 'Accept' : r === 'declined' ? 'Decline' : 'Mark pending'}
                  </Button>
                ))}
                <Button variant="secondary" className="min-h-9 px-3 text-xs" onClick={() => window.confirm('Remove this offer?') && remove.mutate(o.id)}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        empty('No decision recorded yet.')
      )}
      {adding ? (
        <form
          className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault()
            add.mutate(asInput(draft) as OfferIn, { onSuccess: () => setAdding(false) })
          }}
        >
          <Select label="Decision" {...field('decision')}>
            <option value="admitted">Admitted</option>
            <option value="waitlisted">Waitlisted</option>
            <option value="rejected">Rejected</option>
          </Select>
          <Field label="Received on" type="date" {...field('received_on')} />
          <Field label="Reply by" type="date" {...field('response_deadline')} />
          <Field label="Scholarship" {...field('scholarship')} />
          <div className="sm:col-span-2"><TextArea label="Conditions" {...field('conditions')} /></div>
          {add.error && <div className="sm:col-span-2"><Notice tone="danger">{add.error.message}</Notice></div>}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" busy={add.isPending}>Save offer</Button>
            <Button variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={headButton('outline')}>
          <Plus aria-hidden className="size-4" /> Record a decision
        </button>
      )}
    </Block>
  )
}

function ApplicationDetails({ p }: { p: Detail }) {
  const [draft, setDraft] = useState({
    portal_url: p.portal_url ?? '', fee_amount: p.fee_amount ?? '', fee_currency: p.fee_currency,
    submitted_on: p.submitted_on ?? '', reference: p.reference ?? '', notes: p.application_notes ?? '',
  })
  const field = (key: keyof typeof draft) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value })),
  })
  const save = useProgrammeChange((body: Record<string, string>) =>
    call(api.PATCH('/api/applications/{application_id}', { params: { path: { application_id: p.application_id } }, body: asInput(body) })),
  )
  return (
    <Block title="Application">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(draft)
        }}
      >
        <Field label="Portal link" type="url" inputMode="url" {...field('portal_url')} />
        <Field label="Application ID" {...field('reference')} />
        <Field label="Application fee" type="number" min={0} step="any" inputMode="decimal" {...field('fee_amount')} />
        <Select label="Fee currency" {...field('fee_currency')}>
          {['USD', 'EUR', 'INR'].map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Field label="Submitted on" type="date" {...field('submitted_on')} />
        <div className="sm:col-span-2"><TextArea label="Notes" {...field('notes')} /></div>
        {save.error && <div className="sm:col-span-2"><Notice tone="danger">{save.error.message}</Notice></div>}
        <div className="sm:col-span-2"><Button type="submit" busy={save.isPending}>Save</Button></div>
      </form>
    </Block>
  )
}

// Page ----------------------------------------------------------------------------------------

function Facts({ p }: { p: Detail }) {
  const rows: [string, ReactNode][] = [
    ['Tuition', formatMoney(p.tuition_amount, p.tuition_currency) ? `${formatMoney(p.tuition_amount, p.tuition_currency)} ${periodLabel(p.tuition_period)}` : 'Not added'],
    ['Route', p.route === 'direct' ? 'Direct' : 'uni-assist'],
    ['Opens', formatDay(p.opens_on)],
    ['Deadline', p.deadline ? `${formatDay(p.deadline)}${p.days_left !== null && !SETTLED.includes(p.status) ? ` · ${p.days_left < 0 ? 'passed' : `${p.days_left} days`}` : ''}` : 'Not added'],
    ['Degree', p.degree ?? '—'],
    ['Discipline', p.discipline ?? '—'],
    ['Specialization', p.specialization ?? '—'],
    ['Duration', p.duration_months ? `${p.duration_months} months` : '—'],
    ['Language', p.language ?? '—'],
  ]
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-lg font-medium">At a glance</h2>
      <dl className="divide-y divide-border border-y border-border text-[13px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 py-2">
            <dt className="text-text-muted">{k}</dt>
            <dd className="text-right">{v}</dd>
          </div>
        ))}
      </dl>
      <EligibilityBar eligibility={p.eligibility} />
      <div className="flex flex-col gap-1 text-[13px]">
        {p.official_url && <a href={p.official_url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 text-accent">Official page <ExternalLink aria-hidden className="size-3" /></a>}
        {p.portal_url && <a href={p.portal_url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 text-accent">Application portal <ExternalLink aria-hidden className="size-3" /></a>}
      </div>
      {p.fees_note && <p className="text-xs text-text-muted">{p.fees_note}</p>}
      {p.notes && <p className="whitespace-pre-wrap text-xs text-text-muted">{p.notes}</p>}
    </section>
  )
}

function Content({ p }: { p: Detail }) {
  const navigate = useNavigate()
  const accept = useProgrammeChange(() =>
    call(api.POST('/api/programmes/{programme_id}/accept', { params: { path: { programme_id: p.id } } })),
  )
  const remove = useAction(() => call(api.DELETE('/api/programmes/{programme_id}', { params: { path: { programme_id: p.id } } })))
  const place = [p.university.name, p.university.city, p.intake_term && p.intake_year ? `${termName(p.intake_term)} ${p.intake_year}` : null]
  return (
    <div className="space-y-8">
      <PageHead
        eyebrow={<Link to="/universities" className="text-accent">← Universities</Link>}
        title={p.name}
        note={place.filter(Boolean).join(' · ')}
      >
        {!p.accepted && (
          <button type="button" onClick={() => accept.mutate(undefined)} className={headButton('dark')}>Accept from research</button>
        )}
        <Link to={`/universities/${p.id}/edit`} className={headButton('outline')}>Edit</Link>
        <button
          type="button"
          className={headButton('ghost')}
          onClick={() =>
            window.confirm(`Remove ${p.name} and everything tracked for it (requirements, tasks, offers)?`) &&
            remove.mutate(undefined, { onSuccess: () => void navigate('/universities') })
          }
        >
          <Trash2 aria-hidden className="size-4" /> Remove
        </button>
      </PageHead>
      {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-24">
        <div className="min-w-0 space-y-8">
          <Stage p={p} />
          <Requirements p={p} />
          <Checks p={p} />
          <Tasks p={p} />
          <Offers p={p} />
          <ApplicationDetails key={p.application_id + p.status} p={p} />
        </div>
        <div className="min-w-0 space-y-8">
          <Facts p={p} />
        </div>
      </div>
    </div>
  )
}

export function ProgrammeDetail() {
  const { id = '' } = useParams()
  const query = useProgramme(id)
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  return <Content p={query.data} />
}
