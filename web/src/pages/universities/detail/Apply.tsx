import { CircleAlert, FileText } from 'lucide-react'
import { Link } from 'react-router'
import { useState, type FormEvent } from 'react'
import { ChoiceField, Select, TextArea } from '../../../components/form'
import { headButton, Pill } from '../../../components/layout'
import { Button, Field, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput, useProfile } from '../../../lib/profile'
import {
  DOC_KINDS, DOC_STATUS, DOC_SUBMISSION, formatDay, isoDay, LOR_STATUS, parseDay, useProgrammeChange, useReferees,
  type DocumentItem, type Recommender,
} from '../../../lib/planner'
import { empty, FormActions, InlineSelect, Plain, SubTabs, useFieldState, useSub, type Detail } from './shared'

// Portal & fee -----------------------------------------------------------------------------------

function PortalAndFee({ p }: { p: Detail }) {
  const start = {
    portal_name: p.portal_name ?? '', portal_url: p.portal_url ?? '', portal_username: p.portal_username ?? '',
    fee_amount: p.fee_amount ?? '', fee_currency: p.fee_currency, fee_status: p.fee_status,
    fee_paid_on: p.fee_paid_on ?? '', submitted_on: p.submitted_on ?? '', reference: p.reference ?? '',
    notes: p.application_notes ?? '',
  }
  const { draft, field } = useFieldState(start)
  const changed = JSON.stringify(draft) !== JSON.stringify(start)
  const save = useProgrammeChange((body: Record<string, string>) =>
    call(api.PATCH('/api/applications/{application_id}', { params: { path: { application_id: p.application_id } }, body: asInput(body) })),
  )
  return (
    <form
      className="grid gap-10 lg:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate(draft)
      }}
    >
      <Plain title="Portal">
        <div className="space-y-4">
          <ChoiceField label="Portal" options={['uni-assist', 'TUMonline', 'Direct portal', 'Common App', 'Email']} {...field('portal_name')} />
          <UrlField label="Link" {...field('portal_url')} />
          <Field label="Account email or username" autoComplete="off" hint="Never a password." {...field('portal_username')} />
          {p.portal_url && <a href={p.portal_url} target="_blank" rel="noreferrer" className="inline-block text-compact text-accent">Open the portal ↗</a>}
        </div>
      </Plain>
      <Plain title="Fee and submission">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount" type="number" min={0} step="any" inputMode="decimal" {...field('fee_amount')} />
          <Select label="Currency" {...field('fee_currency')}>{['USD', 'EUR', 'INR'].map((c) => <option key={c}>{c}</option>)}</Select>
          <Select label="Status" {...field('fee_status')}>
            <option value="unpaid">Not paid</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
          </Select>
          <Field label="Date paid" type="date" {...field('fee_paid_on')} />
          <Field label="Date submitted" type="date" {...field('submitted_on')} />
          <Field label="Confirmation number" {...field('reference')} />
          <div className="sm:col-span-2"><TextArea label="Notes" {...field('notes')} /></div>
        </div>
        {save.error && <Notice tone="danger">{save.error.message}</Notice>}
        <Button type="submit" busy={save.isPending} disabled={!changed}>Save</Button>
      </Plain>
    </form>
  )
}

// Letters ----------------------------------------------------------------------------------------

const LOR_TONE = { to_ask: 'neutral', requested: 'warning', submitted: 'success', declined: 'danger' } as const

function Letters({ p }: { p: Detail }) {
  const [adding, setAdding] = useState(false)
  const change = useProgrammeChange(({ id, body }: { id: string; body: Partial<Recommender> }) =>
    call(api.PATCH('/api/recommenders/{item_id}', { params: { path: { item_id: id } }, body: asInput(body) })),
  )
  const remove = useProgrammeChange((id: string) =>
    call(api.DELETE('/api/recommenders/{item_id}', { params: { path: { item_id: id } } })),
  )
  const add = useProgrammeChange((body: Record<string, string>) =>
    call(api.POST('/api/applications/{application_id}/recommenders', { params: { path: { application_id: p.application_id } }, body: asInput(body) })),
  )
  const referees = useReferees()
  const profile = useProfile()
  const { draft, field, reset } = useFieldState({
    referee_id: '', name: '', role: '', email: '', status: 'to_ask', requested_on: '', due_on: p.lor_deadline ?? '',
  })
  const attached = new Set(p.recommenders.map((r) => r.referee_id))
  const pickable = (referees.data ?? []).filter((r) => !attached.has(r.id))
  const today = isoDay(new Date())
  const late = (iso: string) => Math.round((parseDay(today).getTime() - parseDay(iso).getTime()) / 86_400_000)
  const attention = (r: Recommender) => {
    if (r.status === 'declined') return 'Needs attention: this letter was declined'
    if (r.status === 'submitted') return null
    if (r.status === 'requested' && r.follow_up_on && r.follow_up_on <= today) {
      const n = late(r.follow_up_on)
      return `Needs attention: follow-up ${n > 0 ? `is ${n} ${n === 1 ? 'day' : 'days'} late` : 'is due today'}`
    }
    if (r.due_on && r.due_on < today) return `Needs attention: ${late(r.due_on)} days past the due date`
    return null
  }
  return (
    <Plain
      title="Recommendation letters"
      intro={`${p.recommenders_done} of ${p.recommenders_total} submitted. A follow-up is suggested a week after an unanswered request.`}
      aside={<button type="button" onClick={() => setAdding(!adding)} className={headButton('primary')}>+ Add recommender</button>}
    >
      {adding && (
        <form
          className="grid gap-3 rounded-lg border border-border-strong bg-background p-4 sm:grid-cols-2"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            const { referee_id, ...rest } = draft
            const body = referee_id ? { ...rest, name: undefined, role: undefined, email: undefined, referee_id } : rest
            add.mutate(body as never, { onSuccess: () => { reset(); setAdding(false) } })
          }}
        >
          {pickable.length > 0 && (
            <div className="sm:col-span-2">
              <Select label="Someone you already listed" {...field('referee_id')}>
                <option value="">A new person</option>
                {pickable.map((r) => <option key={r.id} value={r.id}>{r.name}{r.role ? ` · ${r.role}` : ''}</option>)}
              </Select>
            </div>
          )}
          {!draft.referee_id && (
            <>
              <Field label="Name" required {...field('name')} />
              <Field label="Role" placeholder="Project guide, HOD" {...field('role')} />
              <Field label="Email" type="email" {...field('email')} />
            </>
          )}
          <Select label="Status" {...field('status')}>{LOR_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</Select>
          <Field label="Asked on" type="date" {...field('requested_on')} />
          <Field label="Due on" type="date" {...field('due_on')} />
          <FormActions busy={add.isPending} error={add.error} label="Add recommender" onCancel={() => setAdding(false)} />
        </form>
      )}
      {p.recommenders.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.recommenders.map((r) => {
            const warn = attention(r)
            const dates: [string, string][] = [
              ['Due', r.due_on ? formatDay(r.due_on) : 'Not set'],
              ['Asked', r.requested_on ? formatDay(r.requested_on) : 'Not asked yet'],
            ]
            if (r.follow_up_on && r.status === 'requested') dates.push(['Follow up', formatDay(r.follow_up_on)])
            if (r.submitted_on) dates.push(['Submitted', formatDay(r.submitted_on)])
            return (
              <li key={r.id} className="grid items-start gap-x-8 gap-y-3 py-5 lg:grid-cols-[minmax(0,1.3fr)_14rem_minmax(0,1fr)]">
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-3 text-base font-medium">
                    {r.name}
                    <Pill tone={LOR_TONE[r.status]}>{LOR_STATUS.find((s) => s.value === r.status)!.label}</Pill>
                  </p>
                  {r.role && <p className="text-compact text-text-muted">{r.role}</p>}
                  {r.email && <a href={`mailto:${r.email}`} className="block break-all text-compact text-text-muted">{r.email}</a>}
                  {warn && <p className="flex items-center gap-2 text-compact text-warning"><CircleAlert aria-hidden className="size-4 shrink-0" />{warn}</p>}
                </div>
                <dl className="space-y-1 text-compact">
                  {dates.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-text-muted">{k}</dt><dd>{v}</dd></div>)}
                </dl>
                <div className="min-w-0 space-y-2">
                  <select
                    aria-label={`Letter file from ${r.name}`}
                    value={r.document_id ?? ''}
                    onChange={(event) => change.mutate({ id: r.id, body: { document_id: event.target.value || null } as never })}
                    className="min-h-9 w-full rounded-lg border border-border-strong bg-surface px-2 text-compact"
                  >
                    <option value="">No file selected</option>
                    {(profile.data?.documents ?? []).filter((x) => !x.superseded && x.slot.startsWith('lor')).map((x) => <option key={x.id} value={x.id}>{x.title || x.filename}</option>)}
                  </select>
                  <div className="flex items-center justify-between gap-3">
                    <InlineSelect label={`Status of the letter from ${r.name}`} value={r.status} options={LOR_STATUS} onChange={(status) => change.mutate({ id: r.id, body: { status } })} />
                    <button type="button" className="text-compact text-text-muted hover:text-danger" onClick={() => window.confirm(`Remove ${r.name}?`) && remove.mutate(r.id)}>Remove</button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        empty('No recommenders yet. Most US programmes ask for three; many German ones ask for none.')
      )}
      {(change.error || remove.error) && <Notice tone="danger">{(change.error ?? remove.error)!.message}</Notice>}
    </Plain>
  )
}

// Documents --------------------------------------------------------------------------------------

type Change = (id: string, body: Partial<DocumentItem>) => void
const COLUMNS = 'lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_9rem_10rem_4rem]'

function DocumentRow({ d, change, remove, files }: {
  d: DocumentItem; change: Change; remove: (id: string) => void
  files: { id: string; title: string | null; filename: string }[]
}) {
  const fromProfile = d.source === 'profile'
  return (
    <div className={`grid items-center gap-x-4 gap-y-2 border-t border-border py-4 ${COLUMNS}`}>
      <div className="min-w-0">
        <p className="text-base font-medium">
          {d.label}
          {!d.required && <span className="ml-2 text-xs font-normal text-text-muted">Optional</span>}
        </p>
        <p className="text-compact text-text-muted">
          {fromProfile ? 'From your profile' : 'For this programme'}
          {d.status_source === 'auto' && ' · Ticked by the app'}
          {' · '}
          <button type="button" className="text-accent" onClick={() => change(d.id, { required: !d.required })}>{d.required ? 'Make optional' : 'Make required'}</button>
        </p>
        {d.attention && <p className="text-xs text-warning">{d.attention}</p>}
      </div>
      <div className="min-w-0 text-compact">
        {fromProfile ? (
          d.file === 'missing' ? (
            <span className="flex flex-wrap items-center gap-2">
              <CircleAlert aria-hidden className="size-4 text-danger" />
              <span className="text-danger">Missing</span>
              <Link to="/profile/uploads" className="text-accent">Upload</Link>
            </span>
          ) : (
            <span className="flex items-center gap-2"><FileText aria-hidden className="size-4 shrink-0 text-text-muted" /><span className="truncate">{d.document_title ?? 'File in your profile'}</span></span>
          )
        ) : (
          <select
            aria-label={`File for ${d.label}`}
            value={d.document_id ?? ''}
            onChange={(event) => change(d.id, { document_id: event.target.value || null } as never)}
            className="min-h-8 w-full rounded-lg border border-border-strong bg-surface px-2 text-compact"
          >
            <option value="">No file selected</option>
            {files.map((x) => <option key={x.id} value={x.id}>{x.title || x.filename}</option>)}
          </select>
        )}
      </div>
      <InlineSelect label={`Preparation of ${d.label}`} value={d.status} options={DOC_STATUS} onChange={(status) => change(d.id, { status })} />
      <InlineSelect label={`Submission of ${d.label}`} value={d.submission} options={DOC_SUBMISSION} onChange={(submission) => change(d.id, { submission })} />
      <button type="button" aria-label={`Remove ${d.label}`} className="text-left text-compact text-text-muted hover:text-danger lg:text-right" onClick={() => remove(d.id)}>Remove</button>
    </div>
  )
}

function Documents({ p }: { p: Detail }) {
  const [adding, setAdding] = useState(false)
  const standard = useProgrammeChange(() =>
    call(api.POST('/api/applications/{application_id}/checklist', { params: { path: { application_id: p.application_id } }, body: { standard: true } })),
  )
  const change = useProgrammeChange(({ id, body }: { id: string; body: Partial<DocumentItem> }) =>
    call(api.PATCH('/api/checklist/{item_id}', { params: { path: { item_id: id } }, body: asInput(body) })),
  )
  const remove = useProgrammeChange((id: string) => call(api.DELETE('/api/checklist/{item_id}', { params: { path: { item_id: id } } })))
  const add = useProgrammeChange((body: { kind: string; label: string }) =>
    call(api.POST('/api/applications/{application_id}/documents', { params: { path: { application_id: p.application_id } }, body: asInput(body) })),
  )
  const profile = useProfile()
  const used = new Set(p.documents.map((d) => d.kind))
  const { draft, field, reset } = useFieldState({ kind: DOC_KINDS.find((k) => !used.has(k.value))?.value ?? 'other', label: '' })
  const files = (profile.data?.documents ?? []).filter((x) => !x.superseded)
  return (
    <Plain
      title="Application documents"
      intro="Files you upload in your profile tick the matching item. Attach what was written for this programme here. Having a file is not the same as having sent it."
      aside={
        <>
          <Button variant="secondary" busy={standard.isPending} onClick={() => standard.mutate(undefined)}>
            {p.university.country === 'de' ? 'Add the usual German set' : 'Add the usual documents'}
          </Button>
          <button type="button" onClick={() => setAdding(!adding)} className={headButton('primary')}>+ Add document</button>
        </>
      }
    >
      {adding && (
        <form
          className="grid gap-3 rounded-lg border border-border-strong bg-background p-4 sm:grid-cols-2"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            const label = draft.label.trim() || DOC_KINDS.find((k) => k.value === draft.kind)!.label
            add.mutate({ kind: draft.kind, label }, { onSuccess: () => { reset(); setAdding(false) } })
          }}
        >
          <Select label="Kind" {...field('kind')}>
            {DOC_KINDS.map((k) => <option key={k.value} value={k.value} disabled={k.value !== 'other' && used.has(k.value)}>{k.label}</option>)}
          </Select>
          <Field label="Name" placeholder="Same as the kind if left empty" {...field('label')} />
          <FormActions busy={add.isPending} error={add.error} label="Add" onCancel={() => setAdding(false)} />
        </form>
      )}
      {!p.documents.length && empty('Nothing listed yet. Add the usual documents for this country in one step, then change what does not apply.')}
      {p.documents.length > 0 && (
        <div>
          <div className={`hidden gap-x-4 pb-2 text-compact text-text-muted lg:grid ${COLUMNS}`}>
            <span>Document</span><span>File</span><span>Preparation</span><span>Submission</span><span />
          </div>
          {p.documents.map((d) => (
            <DocumentRow key={d.id} d={d} files={files} change={(id, body) => change.mutate({ id, body })} remove={(id) => remove.mutate(id)} />
          ))}
          <div className="border-t border-border" />
        </div>
      )}
      {(change.error || remove.error || standard.error) && <Notice tone="danger">{(change.error ?? remove.error ?? standard.error)!.message}</Notice>}
    </Plain>
  )
}

const SUBS = ['docs', 'letters', 'portal'] as const

export function ApplyTab({ p }: { p: Detail }) {
  const [sub, setSub] = useSub(SUBS)
  return (
    <div className="space-y-6">
      <SubTabs
        value={sub}
        onChange={setSub}
        items={[
          { key: 'docs', label: `Documents · ${p.documents_done}/${p.documents_total}` },
          { key: 'letters', label: `Letters · ${p.recommenders_done}/${p.recommenders_total}` },
          { key: 'portal', label: 'Portal & fee' },
        ]}
      />
      {sub === 'docs' && <Documents p={p} />}
      {sub === 'letters' && <Letters p={p} />}
      {sub === 'portal' && <PortalAndFee key={p.application_id + p.status + (p.submitted_on ?? '')} p={p} />}
    </div>
  )
}