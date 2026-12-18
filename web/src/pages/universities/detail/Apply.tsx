import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router'
import { type FormEvent, type ReactNode } from 'react'
import { ChoiceField, Select, TextArea } from '../../../components/form'
import { Meter } from '../../../components/planner'
import { Button, Field, Notice, UrlField } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { asInput, useProfile } from '../../../lib/profile'
import { useWide } from '../../../lib/useWide'
import {
  DOC_KINDS, DOC_STATUS, formatDay, LOR_STATUS, useProgrammeChange, useReferees,
  type DocumentItem, type Recommender,
} from '../../../lib/planner'
import { Adder, Block, empty, FormActions, InlineSelect, Remove, useFieldState, type Detail } from './shared'

// Portal, fee and confirmation -----------------------------------------------------------------

function PortalAndFee({ p }: { p: Detail }) {
  const { draft, field } = useFieldState({
    portal_name: p.portal_name ?? '', portal_url: p.portal_url ?? '', portal_username: p.portal_username ?? '',
    fee_amount: p.fee_amount ?? '', fee_currency: p.fee_currency, fee_status: p.fee_status,
    fee_paid_on: p.fee_paid_on ?? '', submitted_on: p.submitted_on ?? '', reference: p.reference ?? '',
    notes: p.application_notes ?? '',
  })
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
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(draft)
        }}
      >
        <ChoiceField label="Portal" options={['uni-assist', 'TUMonline', 'Direct portal', 'Common App', 'Email']} {...field('portal_name')} />
        <UrlField label="Portal link" {...field('portal_url')} />
        <div className="sm:col-span-2">
          <Field label="Account on the portal" autoComplete="off" hint="The email or username you registered with. Never a password." {...field('portal_username')} />
        </div>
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
        <Field label="Submitted on" type="date" {...field('submitted_on')} />
        <Field label="Confirmation number" {...field('reference')} />
        <div className="sm:col-span-2"><TextArea label="Notes" {...field('notes')} /></div>
        {save.error && <div className="sm:col-span-2"><Notice tone="danger">{save.error.message}</Notice></div>}
        <div className="sm:col-span-2"><Button type="submit" busy={save.isPending}>Save</Button></div>
      </form>
    </Block>
  )
}

// Checklist --------------------------------------------------------------------------------------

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
  const wide = useWide()
  const used = new Set(p.documents.map((d) => d.kind))
  const { draft, field, reset } = useFieldState({ kind: DOC_KINDS.find((k) => !used.has(k.value))?.value ?? 'other', label: '' })

  return (
    <Block
      title="Documents"
      intro="Files you upload in your profile tick the matching item. Attach the SOP and letters written for this programme here. To undo a tick, change its status."
      aside={<Meter label="Ready" done={p.documents_done} total={p.documents_total} />}
    >
      {p.documents.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.documents.map((d) => {
            const file = (
              <>
                {d.have === null ? (
                  <select
                    aria-label={`File for ${d.label}`}
                    value={d.document_id ?? ''}
                    onChange={(event) => change.mutate({ id: d.id, body: { document_id: event.target.value || null } as never })}
                    className="min-h-8 w-full max-w-56 rounded-lg border border-border-strong bg-surface px-2 text-xs"
                  >
                    <option value="">No file attached</option>
                    {(profile.data?.documents ?? []).filter((x) => !x.superseded).map((x) => <option key={x.id} value={x.id}>{x.title || x.filename}</option>)}
                  </select>
                ) : (
                  <p className="text-xs text-text-muted">
                    {d.document_title ? `File: ${d.document_title}` : d.have ? 'In your profile' : 'Not in your profile yet'}
                    {d.status_source === 'auto' && ' · ticked by the app'}
                  </p>
                )}
                {d.have === false && d.profile_slot && (
                  <Link to="/profile/uploads" className="text-xs text-accent">Upload it once, every programme sees it</Link>
                )}
              </>
            )
            const options = (
              <>
                <label className="flex min-h-9 w-24 shrink-0 items-center gap-2 text-xs text-text-muted">
                  <input
                    type="checkbox"
                    checked={d.required}
                    onChange={(event) => change.mutate({ id: d.id, body: { required: event.target.checked } })}
                    className="size-4 shrink-0 accent-accent"
                  />
                  Required
                </label>
                <Remove label={`Remove ${d.label}`} onConfirm={() => remove.mutate(d.id)} />
              </>
            )
            const status = (
              <div className="w-32 shrink-0 sm:w-36 [&_select]:w-full">
                <InlineSelect
                  label={`Status of ${d.label}`}
                  value={d.status}
                  options={DOC_STATUS}
                  onChange={(value) => change.mutate({ id: d.id, body: { status: value } })}
                />
              </div>
            )
            const name = <p className={`text-[13px] font-medium ${d.status === 'submitted' ? 'text-text-muted' : ''}`}>{d.label}</p>
            return wide ? (
              <li key={d.id} className="flex items-center gap-4 py-3">
                <div className="min-w-0 grow space-y-1">{name}{file}</div>
                {options}
                {status}
              </li>
            ) : (
              // One line each on a phone; the file and the rest open on request.
              <li key={d.id} className="py-2">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 grow">{name}</div>
                  {status}
                </div>
                <details>
                  <summary className="flex min-h-9 cursor-pointer items-center text-xs text-accent">
                    {d.document_title ? `File: ${d.document_title}` : d.have ? 'In your profile' : 'File and options'}
                  </summary>
                  <div className="space-y-2">
                    {file}
                    <div className="flex items-center justify-between">{options}</div>
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      ) : (
        empty('Nothing listed yet. Add the usual documents for this country in one step, then change what does not apply.')
      )}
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

function Entry({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd>{children}</dd>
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
  return (
    <Block
      title="Recommendation letters"
      aside={<Meter label="Received" done={p.recommenders_done} total={p.recommenders_total} />}
    >
      {p.recommenders.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {p.recommenders.map((r) => (
            <li key={r.id} className="space-y-3 py-4">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{r.name}</p>
                  {r.role && <p className="text-xs text-text-muted">{r.role}</p>}
                  {r.email && <a href={`mailto:${r.email}`} className="text-xs break-all text-accent">{r.email}</a>}
                </div>
                <div className="flex items-center gap-2">
                  <InlineSelect
                    label={`Status of the letter from ${r.name}`}
                    value={r.status}
                    options={LOR_STATUS}
                    onChange={(status) => change.mutate({ id: r.id, body: { status } })}
                  />
                  <Remove label={`Remove ${r.name}`} ask={`Remove ${r.name}?`} onConfirm={() => remove.mutate(r.id)} />
                </div>
              </div>
              <dl className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-x-4 gap-y-3 text-[13px]">
                <Entry label="Asked">{r.requested_on ? formatDay(r.requested_on) : 'Not yet'}</Entry>
                <Entry label="Due">{r.due_on ? formatDay(r.due_on) : '—'}</Entry>
                {r.submitted_on && <Entry label="Received">{formatDay(r.submitted_on)}</Entry>}
                {r.follow_up_on && r.status === 'requested' && (
                  <Entry label="Follow up"><span className="text-warning">{formatDay(r.follow_up_on)}</span></Entry>
                )}
                <Entry label="Letter file">
                  <select
                    aria-label={`Letter file from ${r.name}`}
                    value={r.document_id ?? ''}
                    onChange={(event) => change.mutate({ id: r.id, body: { document_id: event.target.value || null } as never })}
                    className="min-h-8 w-full rounded-lg border border-border-strong bg-surface px-2 text-xs"
                  >
                    <option value="">None attached</option>
                    {(profile.data?.documents ?? []).filter((x) => !x.superseded && x.slot.startsWith('lor')).map((x) => <option key={x.id} value={x.id}>{x.title || x.filename}</option>)}
                  </select>
                </Entry>
              </dl>
            </li>
          ))}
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
    </Block>
  )
}

export function ApplyTab({ p }: { p: Detail }) {
  return (
    <div className="space-y-6">
      <Checklist p={p} />
      <Recommenders p={p} />
      <PortalAndFee key={p.application_id + p.status + (p.submitted_on ?? '')} p={p} />
    </div>
  )
}

