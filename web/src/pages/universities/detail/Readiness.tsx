// What this programme needs and what you already have, plus the two actions that change the
// programme as a whole: answering an offer (asked first) and moving it to the other country.
import { CircleAlert, CircleCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Button, Notice } from '../../../components/ui'
import { api, call } from '../../../lib/api'
import { countryName } from '../../../lib/countries'
import { useProgrammeChange, useRefresh, useAction, type Fit, type ProgrammeRow } from '../../../lib/planner'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Block, type Detail } from './shared'
import type { TabKey } from '../tabs'

const href = (id: string, line: { to?: string | null; tab?: string | null }) =>
  line.to ?? `/universities/${id}${line.tab ? `?tab=${line.tab}` : ''}`

/** What is missing, as one card each with the way to fix it, documents apart from the rest. */
function Needs({ id, lines }: { id: string; lines: Fit['need'] }) {
  const groups = [
    { title: 'Grades and tests', rows: lines.filter((l) => !l.key.startsWith('adm:doc:')) },
    { title: 'Documents', rows: lines.filter((l) => l.key.startsWith('adm:doc:')) },
  ].filter((g) => g.rows.length)
  return (
    <>
      {groups.map((g) => (
        <div key={g.title} className="space-y-2">
          <h3 className="text-xs font-medium text-text-muted">{g.title} to add · {g.rows.length}</h3>
          <ul className="grid gap-2 lg:grid-cols-2">
            {g.rows.map((l) => (
              <li key={l.key} className="flex items-center gap-3 rounded-lg border border-border border-l-4 border-l-warning px-3 py-2 text-compact">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{l.label}</span>
                  <span className="block text-xs text-text-muted">{l.message}</span>
                </span>
                <Link to={href(id, l)} aria-label={`Fix ${l.label}`} className="inline-flex min-h-9 shrink-0 items-center rounded-lg border border-border-strong px-3 text-xs font-medium text-accent">Fix</Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  )
}

export function Warnings({ p, go }: { p: Pick<ProgrammeRow, 'warnings'> & { id: string }; go?: (tab: TabKey) => void }) {
  if (!p.warnings.length) return null
  return (
    <ul className="space-y-2">
      {p.warnings.map((w) => (
        <li key={w.key} className="flex items-start gap-2 rounded-lg bg-warning/12 p-3 text-compact">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <span className="flex-1">{w.message}</span>
          {w.tab && go && <button type="button" onClick={() => go(w.tab as TabKey)} className="shrink-0 text-accent">Open</button>}
        </li>
      ))}
    </ul>
  )
}

export function ReadinessBlock({ p, go }: { p: Detail; go: (tab: TabKey) => void }) {
  const e = p.eligibility
  const done = !p.fit.need.length && (p.fit.have.length > 0 || e.total > 0)
  const total = p.fit.have.length + p.fit.need.length
  const facts = [
    e.total > 0 && e.met === e.total && `Programme requirements ${e.met}/${e.total} met`,
    e.total > 0 && !e.not_met && !e.verify && !e.unspecified && 'All academic requirements satisfied',
    !p.checks.length && p.requirements.some((r) => r.kind !== 'other') && 'Required profile documents available',
    p.documents_done < p.documents_total && 'Programme-specific submission documents may still need to be finalised',
  ].filter(Boolean) as string[]
  return (
    <Block
      title="You have / You need"
      intro="Worked out from your profile. Having a file in your profile is not the same as being ready to submit."
      aside={p.field_match === false ? 'Your field of study is not in this programme’s name' : undefined}
    >
      <Warnings p={p} go={go} />
      {done ? (
        <div className="space-y-2 rounded-lg bg-success/12 p-3 text-compact">
          <p className="flex items-center gap-2 font-medium">
            <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
            Your profile currently satisfies all listed admission requirements
          </p>
          <ul className="list-disc pl-6 text-text-muted">{facts.map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      ) : total > 0 ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">{p.fit.have.length} of {total} in place</p>
          <div aria-hidden className="h-2 overflow-hidden rounded-full bg-border">
            <span className="block h-full bg-success" style={{ width: `${(p.fit.have.length / total) * 100}%` }} />
          </div>
        </div>
      ) : (
        <p className="text-compact text-text-muted">
          Nothing is listed to check yet.{' '}
          <button type="button" onClick={() => go('admission')} className="font-medium text-accent">Add the requirements</button>
        </p>
      )}
      <Needs id={p.id} lines={p.fit.need} />
      {p.fit.have.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-medium text-text-muted">You have · {p.fit.have.length}</h3>
          <ul className="flex flex-wrap gap-2">
            {p.fit.have.map((l) => (
              <li key={l.key} title={l.message} className="inline-flex items-center gap-2 rounded-full bg-success/12 px-3 py-1 text-xs font-medium">
                <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
                {l.label}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Block>
  )
}

// Moving to the other country --------------------------------------------------------------------

export function MoveSheet({ p, onClose }: { p: Detail; onClose: () => void }) {
  const navigate = useNavigate()
  const refresh = useRefresh()
  const plan = useQuery({
    queryKey: ['move-plan', p.id],
    queryFn: () => call(api.GET('/api/programmes/{programme_id}/move', { params: { path: { programme_id: p.id } } })),
  })
  const move = useMutation({
    mutationFn: () => call(api.POST('/api/programmes/{programme_id}/move', { params: { path: { programme_id: p.id } } })),
    onSuccess: () => {
      refresh()
      onClose()
      void navigate('/universities')
    },
  })
  return (
    <Sheet title={`Move to ${plan.data ? countryName(plan.data.to_country) : 'the other country'}`} onClose={onClose}>
      {plan.data && (
        <div className="space-y-3 text-compact">
          <List title="Stays" items={plan.data.keeps} />
          <List title="Changes" items={plan.data.changes} />
          <List title="Cleared" items={plan.data.clears} />
          <p className="text-xs text-text-muted">The programme will be listed under the other country, so it disappears from this view until you switch the toggle.</p>
        </div>
      )}
      {(plan.error || move.error) && <Notice tone="danger">{(plan.error ?? move.error)!.message}</Notice>}
      <div className="flex gap-2 pt-2">
        <Button busy={move.isPending} disabled={!plan.data} onClick={() => move.mutate()}>Move it</Button>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
      </div>
    </Sheet>
  )
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div>
      <p className="text-xs font-medium text-text-muted">{title}</p>
      <ul className="list-disc space-y-0.5 pl-5">{items.map((i) => <li key={i}>{i}</li>)}</ul>
    </div>
  )
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-end justify-center bg-text/40 p-0 sm:items-center sm:p-4">
      <div className="max-h-[90dvh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-2xl bg-surface p-5 sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-lg font-medium">{title}</h2>
          <button type="button" onClick={onClose} className="text-compact text-text-muted">Close</button>
        </div>
        {children}
      </div>
    </div>
  )
}

// Answering an offer: the app proposes, you choose -------------------------------------------------

export function AcceptSheet({ p, onClose }: { p: Detail; onClose: () => void }) {
  const plan = useQuery({
    queryKey: ['accept-plan', p.application_id],
    queryFn: () => call(api.GET('/api/applications/{application_id}/accept-plan', { params: { path: { application_id: p.application_id } } })),
  })
  const [off, setOff] = useState<Set<string>>(new Set())
  const apply = useProgrammeChange((keys: string[]) =>
    call(api.POST('/api/applications/{application_id}/accept-plan', { params: { path: { application_id: p.application_id } }, body: { keys } })),
  )
  const lines = plan.data?.lines ?? []
  const isOn = (l: (typeof lines)[number]) => (l.default ? !off.has(l.key) : off.has(`+${l.key}`))
  const chosen = lines.filter((l) => !l.blocked && isOn(l))
  return (
    <Sheet title={plan.data?.response === 'declined' ? 'You declined this offer' : 'You accepted this offer'} onClose={onClose}>
      <p className="text-compact text-text-muted">Here is what usually follows. Nothing is changed until you apply; untick what you do not want.</p>
      <ul className="divide-y divide-border border-y border-border">
        {lines.map((l) => {
          const on = isOn(l)
          return (
            <li key={l.key} className="flex items-start gap-3 py-2 text-compact">
              <input
                type="checkbox" className="mt-1 size-4 accent-accent" checked={on && !l.blocked} disabled={!!l.blocked}
                aria-label={l.label}
                onChange={() => setOff((s) => { const n = new Set(s); const k = l.default ? l.key : `+${l.key}`; if (n.has(k)) n.delete(k); else n.add(k); return n })}
              />
              <span className="flex-1">{l.label}
                {l.detail && <span className="block text-xs text-text-muted">{l.detail}</span>}
                {l.blocked && <span className="block text-xs text-warning">{l.blocked}</span>}
              </span>
            </li>
          )
        })}
      </ul>
      {apply.error && <Notice tone="danger">{apply.error.message}</Notice>}
      <div className="flex gap-2">
        <Button busy={apply.isPending} disabled={!plan.data} onClick={() => apply.mutate(chosen.map((l) => l.key), { onSuccess: onClose })}>Apply the ticked changes</Button>
        <Button variant="secondary" onClick={onClose}>Not now</Button>
      </div>
    </Sheet>
  )
}

export function useCopyRequirements(p: Detail) {
  return useAction((sourceId: string) =>
    call(api.POST('/api/programmes/{programme_id}/copy-requirements/{source_id}', { params: { path: { programme_id: p.id, source_id: sourceId } } })),
  )
}
