import { ExternalLink, Flag, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Select, TextArea } from '../../../components/form'
import { headButton, Pill } from '../../../components/layout'
import { VerdictLabel } from '../../../components/planner'
import { Field, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput, useProfile } from '../../../lib/profile'
import { testOptionsFor } from '../../../lib/testScores'
import { useAreaChoices } from '../../../lib/syllabus'
import {
  formatDay, GPA_SCALES, isoDay, policyLabel, useProgrammes, useProgrammeChange, type RequirementIn,
} from '../../../lib/planner'
import { useCopyRequirements } from './Readiness'
import { Block, empty, Facts, FormActions, Remove, Row, useFieldState, type Detail } from './shared'
import { PasteRequirements } from './Paste'

const SOURCE = { official: 'Official', third_party: 'Third party', ai: 'AI summary' }

function RequirementForm({ p, onDone }: { p: Detail; onDone: () => void }) {
  const { draft, field } = useFieldState({
    kind: 'test', label: '', test_name: '', min_value: '', section_min: '', validity_months: '',
    document_slot: 'sop', subject_area: 'mathematics', source_url: '', source_kind: 'official',
    verified_on: '', evidence: '',
  })
  const add = useProgrammeChange((body: RequirementIn) =>
    call(api.POST('/api/programmes/{programme_id}/requirements', { params: { path: { programme_id: p.id } }, body })),
  )
  const areas = useAreaChoices()
  const profile = useProfile()
  // The tests offered are the ones your profile has plus the usual ones for this country.
  const known = [...new Set([
    ...(profile.data?.tests ?? []).map((t) => t.name),
    ...testOptionsFor(p.university.country).map((o) => o.value).filter((n) => n !== 'Other'),
  ])]
  function submit(event: FormEvent) {
    event.preventDefault()
    const body = {
      ...draft,
      subject_area: draft.kind === 'subject_area' ? draft.subject_area : '',
      test_name: draft.kind === 'test' ? draft.test_name : '',
      section_min: draft.kind === 'test' ? draft.section_min : '',
      validity_months: draft.kind === 'test' ? draft.validity_months : '',
    }
    add.mutate(asInput(body) as RequirementIn, { onSuccess: onDone })
  }
  const numeric = draft.kind === 'test' || draft.kind === 'subject_area'
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <Select label="What kind" {...field('kind')}>
        <option value="test">Test score (IELTS, TOEFL, GRE, GMAT)</option>
        <option value="subject_area">Background: subject area</option>
        <option value="other">Something else</option>
      </Select>
      <Field label="Label" required placeholder="IELTS overall 6.5" {...field('label')} />
      {draft.kind === 'test' && (
        <>
          <Select label="Test" {...field('test_name')}>
            <option value="">Choose a test</option>
            {known.map((n) => <option key={n} value={n}>{n}</option>)}
          </Select>
          <Field label="Minimum overall" type="number" step="any" min={0} inputMode="decimal" {...field('min_value')} />
          <Field label="Minimum in each section" type="number" step="any" min={0} inputMode="decimal" hint="Listening, reading, writing, speaking." {...field('section_min')} />
          <Field label="Result valid for (months)" type="number" min={1} max={120} inputMode="numeric" hint="IELTS and TOEFL are usually 24." {...field('validity_months')} />
        </>
      )}
      {draft.kind === 'subject_area' && (
        <>
          <Select label="Subject area" {...field('subject_area')}>
            {(areas.data ?? []).map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
          </Select>
          <Field label="Minimum credits" type="number" step="any" min={0} inputMode="decimal" {...field('min_value')} />
        </>
      )}
      {!numeric && <span />}
      <UrlField label="Source link" {...field('source_url')} />
      <Select label="Source type" {...field('source_kind')}>
        <option value="official">Official page</option>
        <option value="third_party">Third party</option>
        <option value="ai">AI summary</option>
      </Select>
      <Field label="Checked on" type="date" hint="Today if left empty." {...field('verified_on')} />
      <div className="sm:col-span-2"><TextArea label="Evidence (quote from the source)" {...field('evidence')} /></div>
      <FormActions busy={add.isPending} error={add.error} label="Add requirement" onCancel={onDone} />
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
  const toRule = useProgrammeChange((id: string) =>
    call(api.POST('/api/requirements/{requirement_id}/to-grade-rule', { params: { path: { requirement_id: id } } })),
  )
  const copy = useCopyRequirements(p)
  const siblings = (useProgrammes().data?.programmes ?? []).filter((x) => x.university.id === p.university.id && x.id !== p.id)
  const flag = useProgrammeChange((recheck: boolean) =>
    call(api.PATCH('/api/programmes/{programme_id}', { params: { path: { programme_id: p.id } }, body: { recheck } })),
  )
  return (
    <Block
      title="Requirements tracked against your profile"
      intro="Each one is compared with your profile. Documents are on the Application tab; the minimum grade is in the admission rules above. Add language test minimums here, with the section minimum and how long a result stays valid."
      aside={
        <button type="button" onClick={() => flag.mutate(!p.recheck)} className="inline-flex min-h-9 items-center gap-1 text-accent">
          <Flag aria-hidden className="size-4" />
          {p.recheck ? 'Clear recheck flag' : 'Flag for recheck'}
        </button>
      }
    >
      {p.recheck && <Notice tone="danger" persistent>Flagged: confirm these on the official page. Passed requirements show as “needs verification” until you clear the flag.</Notice>}
      {p.requirements.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.requirements.map((r) => (
            <li key={r.id} className="py-1">
              <Row
                summary={
                  <>
                    <span className="block text-compact font-medium">{r.label}</span>
                    <span className="block text-xs text-text-muted">{r.message}</span>
                  </>
                }
                aside={
                  <>
                    {/* Anything not from the official page says so without being opened. */}
                    {r.source_kind !== 'official' && <Pill tone={r.source_kind === 'ai' ? 'warning' : 'neutral'}>{SOURCE[r.source_kind]}</Pill>}
                    {r.kind === 'document' && r.verdict === 'met' ? (
                      <Pill tone="success">You have the file</Pill>
                    ) : (
                      <VerdictLabel verdict={r.verdict} />
                    )}
                  </>
                }
              >
              {r.section_mins && Object.keys(r.section_mins).length > 0 && (
                <p className="text-xs text-text-muted">
                  At least {Object.entries(r.section_mins).map(([part, v]) => `${part} ${v}`).join(', ')}
                </p>
              )}
              {r.kind === 'test' && (r.section_min || r.validity_months) && (
                <p className="text-xs text-text-muted">
                  {r.section_min ? `At least ${r.section_min} in each section` : ''}
                  {r.section_min && r.validity_months ? ' · ' : ''}
                  {r.validity_months ? `Valid for ${r.validity_months} months` : ''}
                </p>
              )}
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
                {r.kind === 'other' && (
                  <button type="button" className="text-accent" onClick={() => edit.mutate({ id: r.id, body: { confirmed_on: r.confirmed_on ? null : isoDay(new Date()) } })}>
                    {r.confirmed_on ? 'Not checked after all' : 'I have checked this'}
                  </button>
                )}
                {r.kind === 'cgpa' && (
                  <button type="button" className="text-accent" onClick={() => toRule.mutate(r.id)}>Move to the grade rule</button>
                )}
                <span className="ml-auto"><Remove label={`Remove ${r.label}`} ask={`Remove “${r.label}”?`} onConfirm={() => remove.mutate(r.id)} /></span>
              </p>
              {r.evidence && <blockquote className="border-l-2 border-border pl-3 text-xs italic text-text-muted">{r.evidence}</blockquote>}
              </Row>
            </li>
          ))}
        </ul>
      ) : (
        empty('No requirements yet. Add the ones from the official page; each is compared with your profile.')
      )}
      <Checks p={p} />
      {toRule.error && <Notice tone="danger">{toRule.error.message}</Notice>}
      {siblings.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
          Copy the requirements from another programme at {p.university.name}
          <select
            aria-label="Copy requirements from"
            value=""
            onChange={(event) => event.target.value && copy.mutate(event.target.value)}
            className="min-h-9 rounded-lg border border-border-strong bg-surface px-2 text-compact"
          >
            <option value="">Choose one</option>
            {siblings.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
      )}
      {adding ? (
        <div className="rounded-lg border border-border-strong bg-background p-4"><RequirementForm p={p} onDone={() => setAdding(false)} /></div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={headButton('outline')}>
          <Plus aria-hidden className="size-4" /> Add requirement
        </button>
      )}
    </Block>
  )
}

function Policy({ p }: { p: Detail }) {
  const scale = GPA_SCALES.find((g) => g.value === p.gpa_scale)?.label
  const german = p.university.country === 'de' || p.gpa_scale === 'de'
  return (
    <Block
      title="Official admission rules"
      intro="What the programme asks, and how your profile measures up. Change these with Edit."
      aside={<Link to={`/universities/${p.id}/edit`} className="text-accent">Edit</Link>}
    >
      {p.admission_checks.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.admission_checks.map((c) => (
            <li key={c.key} className="flex flex-wrap items-start justify-between gap-2 py-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-compact font-medium">{c.label}</p>
                <p className="text-xs text-text-muted">{c.message}</p>
              </div>
              <VerdictLabel verdict={c.verdict} />
            </li>
          ))}
        </ul>
      ) : (
        empty('Add a minimum grade, a GRE or GMAT rule or the APS rule with Edit, and each is checked against your profile here.')
      )}
      {p.grade_converted && german && (
        <div className="rounded-lg bg-surface-muted p-3 text-compact">
          <p>
            Your CGPA is about <strong className="text-xl tabular-nums">{p.grade_converted}</strong> on the German scale (1.0 is best, 4.0 is the lowest pass).
          </p>
          <details>
            <summary className="flex min-h-9 cursor-pointer items-center text-xs font-medium text-accent">How this was worked out</summary>
            <p className="text-xs text-text-muted">{p.grade_how}</p>
          </details>
        </div>
      )}
      <Row summary={<span className="text-compact font-medium">Everything entered, with notes</span>}>
      <Facts
        rows={[
          ['Minimum grade', p.min_gpa ? `${p.min_gpa}${scale ? ` · ${scale}` : ''}` : null],
          ['GRE', policyLabel(p.gre_policy)],
          ['GMAT', policyLabel(p.gmat_policy)],
          ...(p.university.country === 'de'
            ? ([['APS certificate', p.aps_required === null ? 'Not checked yet' : p.aps_required ? 'Required' : 'Not required']] as [string, string][])
            : []),
          ['Work experience', p.work_experience_months !== null ? `${p.work_experience_months} months` : null],
        ]}
      />
      {[
        ['How they convert your grade', p.grade_note],
        ['Required background', p.background_note],
        ['Tests and other notes', p.test_note],
        ['Work experience', p.work_experience_note],
      ].map(([title, text]) =>
        text ? (
          <div key={title} className="space-y-0.5 text-compact">
            <p className="text-text-muted">{title}</p>
            <p className="whitespace-pre-wrap">{text}</p>
          </div>
        ) : null,
      )}
      </Row>
    </Block>
  )
}

function Checks({ p }: { p: Detail }) {
  const colour = { missing: 'danger', expired: 'warning', unreadable: 'warning', incomplete: 'warning' } as const
  const names = { missing: 'Missing', expired: 'Expired', unreadable: 'Unreadable', incomplete: 'Incomplete' }
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-medium text-text-muted">Missing from your profile</h3>
      {p.checks.length ? (
        <>
          <ul className="divide-y divide-border border-y border-border">
            {p.checks.map((c, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2 text-compact">
                <span>{c.message}</span>
                <Pill tone={colour[c.code]}>{names[c.code]}</Pill>
              </li>
            ))}
          </ul>
          <Link to="/profile/uploads" className="text-xs font-medium text-accent">Open uploads →</Link>
        </>
      ) : (
        empty(p.requirements.some((r) => r.kind !== 'other') ? 'Your profile has something for every listed requirement. That does not guarantee admission.' : 'Add document and test requirements to run this check.')
      )}
    </div>
  )
}

export function AdmissionTab({ p }: { p: Detail }) {
  return (
    <div className="space-y-6">
      <Policy p={p} />
      <Requirements p={p} />
      <PasteRequirements programmeId={p.id} officialUrl={p.official_url} />
    </div>
  )
}
