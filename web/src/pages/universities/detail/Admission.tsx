import { ExternalLink, Flag, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Select, TextArea } from '../../../components/form'
import { headButton, Pill } from '../../../components/layout'
import { VerdictLabel } from '../../../components/planner'
import { Field, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput } from '../../../lib/profile'
import { useAreaChoices } from '../../../lib/syllabus'
import {
  DOCUMENTS, formatDay, GPA_SCALES, policyLabel, useProgrammeChange, type RequirementIn,
} from '../../../lib/planner'
import { Block, empty, Facts, FormActions, Remove, useFieldState, type Detail } from './shared'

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
  function submit(event: FormEvent) {
    event.preventDefault()
    const body = {
      ...draft,
      document_slot: draft.kind === 'document' ? draft.document_slot : '',
      subject_area: draft.kind === 'subject_area' ? draft.subject_area : '',
      test_name: draft.kind === 'test' ? draft.test_name : '',
      section_min: draft.kind === 'test' ? draft.section_min : '',
      validity_months: draft.kind === 'test' ? draft.validity_months : '',
    }
    add.mutate(asInput(body) as RequirementIn, { onSuccess: onDone })
  }
  const numeric = draft.kind === 'cgpa' || draft.kind === 'test' || draft.kind === 'subject_area'
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <Select label="What kind" {...field('kind')}>
        <option value="test">Test score (IELTS, TOEFL, GRE, GMAT)</option>
        <option value="cgpa">Minimum CGPA</option>
        <option value="document">Document</option>
        <option value="subject_area">Background: subject area</option>
        <option value="other">Something else</option>
      </Select>
      <Field label="Label" required placeholder="IELTS overall 6.5" {...field('label')} />
      {draft.kind === 'test' && (
        <>
          <Field label="Test name" placeholder="IELTS" hint="Matched with the tests in your profile." {...field('test_name')} />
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
      {draft.kind === 'cgpa' && <Field label="Minimum" type="number" step="any" min={0} inputMode="decimal" {...field('min_value')} />}
      {draft.kind === 'document' && (
        <Select label="Document" {...field('document_slot')}>
          {DOCUMENTS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
        </Select>
      )}
      {!numeric && draft.kind !== 'document' && <span />}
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
  const flag = useProgrammeChange((recheck: boolean) =>
    call(api.PATCH('/api/programmes/{programme_id}', { params: { path: { programme_id: p.id } }, body: { recheck } })),
  )
  return (
    <Block
      title="Requirements"
      intro="Each one is compared with your profile. Add language test minimums here, with the section minimum and how long a result stays valid."
      aside={
        <button type="button" onClick={() => flag.mutate(!p.recheck)} className="inline-flex min-h-9 items-center gap-1 text-accent">
          <Flag aria-hidden className="size-3.5" />
          {p.recheck ? 'Clear recheck flag' : 'Flag for recheck'}
        </button>
      }
    >
      {p.recheck && <Notice tone="danger" persistent>Flagged: confirm these on the official page. Passed requirements show as “needs verification” until you clear the flag.</Notice>}
      {p.requirements.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.requirements.map((r) => (
            <li key={r.id} className="space-y-1 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <span className="text-[13px] font-medium">{r.label}</span>
                <VerdictLabel verdict={r.verdict} />
              </div>
              <p className="text-xs text-text-muted">{r.message}</p>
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
                <span className="ml-auto"><Remove label={`Remove ${r.label}`} ask={`Remove “${r.label}”?`} onConfirm={() => remove.mutate(r.id)} /></span>
              </p>
              {r.evidence && <blockquote className="border-l-2 border-border pl-3 text-xs italic text-text-muted">{r.evidence}</blockquote>}
            </li>
          ))}
        </ul>
      ) : (
        empty('No requirements yet. Add the ones from the official page; each is compared with your profile.')
      )}
      {adding ? (
        <div className="rounded-xl border border-border-strong bg-background p-4"><RequirementForm p={p} onDone={() => setAdding(false)} /></div>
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
      title="Their admission rules"
      intro="What the programme asks, and how your profile measures up. Change these with Edit."
      aside={<Link to={`/universities/${p.id}/edit`} className="text-accent">Edit</Link>}
    >
      {p.admission_checks.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.admission_checks.map((c) => (
            <li key={c.key} className="flex flex-wrap items-start justify-between gap-2 py-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[13px] font-medium">{c.label}</p>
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
        <p className="rounded-lg bg-surface-muted p-3 text-[13px]">
          Your CGPA is about <strong className="tabular-nums">{p.grade_converted}</strong> on the German scale (1.0 is best, 4.0 is the lowest pass).
          <span className="block text-xs text-text-muted">{p.grade_how}</span>
        </p>
      )}
      <Facts
        rows={[
          ['Minimum grade', p.min_gpa ? `${p.min_gpa}${scale ? ` · ${scale}` : ''}` : null],
          ['GRE', policyLabel(p.gre_policy)],
          ['GMAT', policyLabel(p.gmat_policy)],
          ['APS certificate', p.aps_required === null ? 'Not checked yet' : p.aps_required ? 'Required' : 'Not required'],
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
          <div key={title} className="space-y-0.5 text-[13px]">
            <p className="text-text-muted">{title}</p>
            <p className="whitespace-pre-wrap">{text}</p>
          </div>
        ) : null,
      )}
    </Block>
  )
}

function Checks({ p }: { p: Detail }) {
  const colour = { missing: 'danger', expired: 'warning', unreadable: 'warning', incomplete: 'warning' } as const
  const names = { missing: 'Missing', expired: 'Expired', unreadable: 'Unreadable', incomplete: 'Incomplete' }
  return (
    <Block title="Missing from your profile" intro="Documents and test results the requirements above need that your profile does not have yet.">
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
      {p.checks.length > 0 && <Link to="/profile/uploads" className="text-xs font-medium text-accent">Open uploads →</Link>}
    </Block>
  )
}

export function AdmissionTab({ p }: { p: Detail }) {
  return (
    <div className="space-y-6">
      <Policy p={p} />
      <Requirements p={p} />
      <Checks p={p} />
    </div>
  )
}
