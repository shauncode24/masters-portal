import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router'
import { type FormEvent, type ReactNode } from 'react'
import { ChoiceField, Select, TextArea } from '../../../components/form'
import { Pill } from '../../../components/layout'
import { Meter } from '../../../components/planner'
import { Button, Field, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput, useProfile } from '../../../lib/profile'
import {
  DOC_KINDS, DOC_STATUS, DOC_SUBMISSION, formatDay, formatMoney, isoDay, LOR_STATUS, useProgrammeChange, useReferees,
  type DocumentItem, type Recommender,
} from '../../../lib/planner'
import { Adder, Block, empty, FormActions, InlineSelect, Remove, Row, useFieldState, type Detail } from './shared'

// Portal, fee and confirmation -----------------------------------------------------------------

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
    <Block
      title="Portal, fee and confirmation"
      aside={p.portal_url && (
        <a href={p.portal_url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 text-accent">
          Open the portal <ExternalLink aria-hidden className="size-3" />
        </a>
      )}
    >
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(draft)
        }}
      >
        <Group title="Application portal" now={p.portal_name ?? 'Not chosen'}>
          <ChoiceField label="Portal" options={['uni-assist', 'TUMonline', 'Direct portal', 'Common App', 'Email']} {...field('portal_name')} />
          <UrlField label="Portal link" {...field('portal_url')} />
          <div className="sm:col-span-2">
            <Field label="Account on the portal" autoComplete="off" hint="The email or username you registered with. Never a password." {...field('portal_username')} />
          </div>
        </Group>
        <Group
          title="Fee and payment"
          now={p.fee_status === 'waived' ? 'Waived' : p.fee_amount ? `${formatMoney(p.fee_amount, p.fee_currency)} · ${p.fee_status === 'paid' ? 'paid' : 'not paid'}` : 'Not added'}
        >
          <Field label="Application fee" type="number" min={0} step="any" inputMode="decimal" {...field('fee_amount')} />
          <Select label="Fee currency" {...field('fee_currency')}>
            {['USD', 'EUR', 'INR'].map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Fee status" {...field('fee_status')}>
            <option value="unpaid">Not paid</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
          </Select>
          <Field label="Paid on" type="date" {...field('fee_paid_on')} />
        </Group>
        <Group title="Submission confirmation" now={p.submitted_on ? `Submitted ${formatDay(p.submitted_on)}` : 'Not submitted'}>
          <Field label="Submitted on" type="date" {...field('submitted_on')} />
          <Field label="Confirmation number" {...field('reference')} />
        </Group>
        <details>
          <summary className="flex min-h-9 cursor-pointer items-center text-compact font-medium text-accent">
            {p.application_notes ? 'Notes' : 'Add notes'}
          </summary>
          <TextArea label="Notes" {...field('notes')} />
        </details>
        {save.error && <Notice tone="danger">{save.error.message}</Notice>}
        {(changed || save.isPending) && <Button type="submit" busy={save.isPending}>Save</Button>}
      </form>
    </Block>
  )
}

function Group({ title, now, children }: { title: string; now: string; children: ReactNode }) {
  return (
    <div className="border-b border-border">
      <Row
        summary={<span className="text-compact font-medium">{title}</span>}
        aside={<span className="text-xs text-text-muted">{now}</span>}
      >
        <fieldset aria-label={title} className="grid gap-3 sm:grid-cols-2">
          {children}
        </fieldset>
      </Row>
    </div>
  )
}

// Recommenders -----------------------------------------------------------------------------------

function Recommenders({ p }: { p: Detail }) {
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
  return (
    <div className="space-y-3">
      <Meter label="Submitted" done={p.recommenders_done} total={p.recommenders_total} />
      {p.recommenders.length ? (
        <ul className="divide-y divide-border">
          {p.recommenders.map((r) => {
            const late = r.status !== 'submitted' && ((r.follow_up_on && r.follow_up_on <= today) || (r.due_on && r.due_on < today))
            return (
              <li key={r.id} className="py-1">
                <Row
                  summary={
                    <>
                      <span className="flex flex-wrap items-center gap-2 text-compact font-medium">
                        {r.name}
                        {(late || r.status === 'declined') && <Pill tone="warning">Needs attention</Pill>}
                      </span>
                      <span className="block text-xs text-text-muted">Due {r.due_on ? formatDay(r.due_on) : 'not set'}</span>
                    </>
                  }
                  aside={
                    <InlineSelect
                      label={`Status of the letter from ${r.name}`}
                      value={r.status}
                      options={LOR_STATUS}
                      onChange={(status) => change.mutate({ id: r.id, body: { status } })}
                    />
                  }
                >
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                    {r.role && <span>{r.role}</span>}
                    {r.email && <a href={`mailto:${r.email}`} className="break-all text-accent">{r.email}</a>}
                    <span>{r.requested_on ? `Asked ${formatDay(r.requested_on)}` : 'Not asked yet'}</span>
                    {r.submitted_on && <span>Submitted {formatDay(r.submitted_on)}</span>}
                    {r.follow_up_on && r.status === 'requested' && <span className="text-warning">Follow up {formatDay(r.follow_up_on)}</span>}
                  </p>
                  <div className="flex items-center gap-2">
                <select
                  aria-label={`Letter file from ${r.name}`}
                  value={r.document_id ?? ''}
                  onChange={(event) => change.mutate({ id: r.id, body: { document_id: event.target.value || null } as never })}
                  className="min-h-8 w-full rounded-lg border border-border-strong bg-surface px-2 text-xs"
                >
                  <option value="">No file selected</option>
                  {(profile.data?.documents ?? []).filter((x) => !x.superseded && x.slot.startsWith('lor')).map((x) => <option key={x.id} value={x.id}>{x.title || x.filename}</option>)}
                </select>
                    <Remove label={`Remove ${r.name}`} ask={`Remove ${r.name}?`} onConfirm={() => remove.mutate(r.id)} />
                  </div>
                </Row>
              </li>
            )
          })}
        </ul>
      ) : (
        empty('No recommenders yet. Most US programmes ask for three; many German ones ask for none.')
      )}
      {(change.error || remove.error) && <Notice tone="danger">{(change.error ?? remove.error)!.message}</Notice>}
      <Adder label="Add a recommender">
        {(close) => (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(event: FormEvent) => {
              event.preventDefault()
              const { referee_id, ...rest } = draft
              const body = referee_id ? { ...rest, name: undefined, role: undefined, email: undefined, referee_id } : rest
              add.mutate(body as never, { onSuccess: () => { reset(); close() } })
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
            <Select label="Status" {...field('status')}>
              {LOR_STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </Select>
            <Field label="Asked on" type="date" {...field('requested_on')} />
            <Field label="Due on" type="date" hint={p.lor_deadline ? 'Starts at the programme’s letter deadline.' : undefined} {...field('due_on')} />
            <FormActions busy={add.isPending} error={add.error} label="Add recommender" onCancel={close} />
          </form>
        )}
      </Adder>
    </div>
  )
}

// Checklist --------------------------------------------------------------------------------------

type Change = (id: string, body: Partial<DocumentItem>) => void

/** How far a document has got, in a word: sent, else missing, else how far it is written. */
function state(d: DocumentItem, hideFile: boolean) {
  if (d.submission !== 'not_submitted') {
    return { text: DOC_SUBMISSION.find((x) => x.value === d.submission)!.label, tone: 'success' as const }
  }
  if (!hideFile && d.file === 'missing') return { text: 'Missing', tone: 'neutral' as const }
  const text = DOC_STATUS.find((x) => x.value === d.status)!.label
  return { text: `${text}, not submitted`, tone: d.status === 'final' ? ('warning' as const) : ('neutral' as const) }
}

/** One document on a line; opened, the file it needs, how far it is written and whether it has gone. */
function DocumentRow({
  d, change, remove, files, hideFile = false,
}: {
  d: DocumentItem; change: Change; remove: (id: string) => void
  files: { id: string; title: string | null; filename: string }[]; hideFile?: boolean
}) {
  const now = state(d, hideFile)
  return (
    <Row
      summary={
        <span className="flex flex-wrap items-center gap-2 text-compact font-medium">
          {d.label}
          {!d.required && <span className="text-xs font-normal text-text-muted">Optional</span>}
          {!hideFile && d.attention && <Pill tone="warning">{d.attention}</Pill>}
        </span>
      }
      aside={<Pill tone={now.tone}>{now.text}</Pill>}
    >
    <div className="grid grid-cols-2 items-start gap-x-3 gap-y-2 lg:grid-cols-[minmax(0,1fr)_8.5rem_9.5rem_auto]">
      <div className="col-span-2 min-w-0 space-y-1 lg:col-span-1">
        <p className="text-xs text-text-muted">
          {d.source === 'profile' ? 'From your profile' : 'For this programme'}
          {d.document_title && ` · ${d.document_title}`}
          {d.status_source === 'auto' && ' · ticked by the app'}
        </p>
        {!hideFile && d.source === 'programme' && (
          <select
            aria-label={`File for ${d.label}`}
            value={d.document_id ?? ''}
            onChange={(event) => change(d.id, { document_id: event.target.value || null } as never)}
            className="min-h-8 w-full max-w-64 rounded-lg border border-border-strong bg-surface px-2 text-xs"
          >
            <option value="">No file selected</option>
            {files.map((x) => <option key={x.id} value={x.id}>{x.title || x.filename}</option>)}
          </select>
        )}
        {d.source === 'profile' && d.file === 'missing' && (
          <Link to="/profile/uploads" className="text-xs text-accent">Upload it once, every programme sees it</Link>
        )}
      </div>
      <label className="min-w-0 space-y-1 text-xs text-text-muted [&_select]:w-full">
        <span className="block">Preparation</span>
        <InlineSelect label={`Preparation of ${d.label}`} value={d.status} options={DOC_STATUS} onChange={(status) => change(d.id, { status })} />
      </label>
      <label className="min-w-0 space-y-1 text-xs text-text-muted [&_select]:w-full">
        <span className="block">Submission</span>
        <InlineSelect label={`Submission of ${d.label}`} value={d.submission} options={DOC_SUBMISSION} onChange={(submission) => change(d.id, { submission })} />
      </label>
      <div className="col-span-2 flex items-center justify-end gap-2 lg:col-span-1 lg:pt-4">
        <label className="flex min-h-9 items-center gap-2 text-xs text-text-muted">
          <input type="checkbox" checked={d.required} onChange={(event) => change(d.id, { required: event.target.checked })} className="size-4 accent-accent" />
          Required
        </label>
        <Remove label={`Remove ${d.label}`} onConfirm={() => remove(d.id)} />
      </div>
    </div>
    </Row>
  )
}

function Checklist({ p }: { p: Detail }) {
  const standard = useProgrammeChange(() =>
    call(api.POST('/api/applications/{application_id}/checklist', { params: { path: { application_id: p.application_id } }, body: { standard: true } })),
  )
  const change = useProgrammeChange(({ id, body }: { id: string; body: Partial<DocumentItem> }) =>
    call(api.PATCH('/api/checklist/{item_id}', { params: { path: { item_id: id } }, body: asInput(body) })),
  )
  const remove = useProgrammeChange((id: string) =>
    call(api.DELETE('/api/checklist/{item_id}', { params: { path: { item_id: id } } })),
  )
  const add = useProgrammeChange((body: { kind: string; label: string }) =>
    call(api.POST('/api/applications/{application_id}/documents', { params: { path: { application_id: p.application_id } }, body: asInput(body) })),
  )
  const profile = useProfile()
  const used = new Set(p.documents.map((d) => d.kind))
  const { draft, field, reset } = useFieldState({ kind: DOC_KINDS.find((k) => !used.has(k.value))?.value ?? 'other', label: '' })
  const files = (profile.data?.documents ?? []).filter((x) => !x.superseded)
  const row = (d: DocumentItem, hideFile = false) => (
    <DocumentRow d={d} files={files} hideFile={hideFile} change={(id, body) => change.mutate({ id, body })} remove={(id) => remove.mutate(id)} />
  )
  const letters = p.documents.find((d) => d.kind === 'lor')
  const others = p.documents.filter((d) => d !== letters)

  return (
    <Block
      title="Documents"
      intro="Files you upload in your profile tick the matching item. Attach what was written for this programme here. Having a file is not the same as having sent it."
      aside={<Meter label="Final" done={p.documents_done} total={p.documents_total} />}
    >
      {!p.documents.length && empty('Nothing listed yet. Add the usual documents for this country in one step, then change what does not apply.')}
      <ul className="divide-y divide-border border-y border-border">
        {others.map((d) => <li key={d.id} className="py-1">{row(d)}</li>)}
        <li className="space-y-3 py-3">
          {letters ? row(letters, p.recommenders.length > 0) : <p className="text-compact font-medium">Recommendation letters</p>}
          <div className="border-l-2 border-border pl-3 sm:pl-4">
            <Recommenders p={p} />
          </div>
        </li>
      </ul>
      {(change.error || remove.error || standard.error) && <Notice tone="danger">{(change.error ?? remove.error ?? standard.error)!.message}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" busy={standard.isPending} onClick={() => standard.mutate(undefined)}>
          Add the usual documents
        </Button>
        <Adder label="Add a document">
          {(close) => (
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(event: FormEvent) => {
                event.preventDefault()
                const label = draft.label.trim() || DOC_KINDS.find((k) => k.value === draft.kind)!.label
                add.mutate({ kind: draft.kind, label }, { onSuccess: () => { reset(); close() } })
              }}
            >
              <Select label="Kind" {...field('kind')}>
                {DOC_KINDS.map((k) => <option key={k.value} value={k.value} disabled={k.value !== 'other' && used.has(k.value)}>{k.label}</option>)}
              </Select>
              <Field label="Name" placeholder="Same as the kind if left empty" {...field('label')} />
              <FormActions busy={add.isPending} error={add.error} label="Add" onCancel={close} />
            </form>
          )}
        </Adder>
      </div>
    </Block>
  )
}

export function ApplyTab({ p }: { p: Detail }) {
  return (
    <div className="space-y-6">
      <Checklist p={p} />
      <PortalAndFee key={p.application_id + p.status + (p.submitted_on ?? '')} p={p} />
    </div>
  )
}

