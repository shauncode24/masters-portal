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

export function FitList({ id, fit }: { id: string; fit: Fit }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <p className="mb-1 text-xs font-medium text-text-muted">You have</p>
        {fit.have.length ? (
          <ul className="divide-y divide-border border-y border-border">
            {fit.have.map((l) => (
              <li key={l.key} className="flex items-start gap-2 py-2 text-[13px]">
                <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                <span className="min-w-0 flex-1">{l.label}<span className="block text-xs text-text-muted">{l.message}</span></span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-text-muted">Nothing from your profile applies yet.</p>
        )}
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-text-muted">You need</p>
        {fit.need.length ? (
          <ul className="divide-y divide-border border-y border-border">
            {fit.need.map((l) => (
              <li key={l.key} className="flex items-start gap-2 py-2 text-[13px]">
                <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                <span className="min-w-0 flex-1">{l.label}<span className="block text-xs text-text-muted">{l.message}</span></span>
                <Link to={href(id, l)} className="shrink-0 text-accent">Fix</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-success">Everything this programme asks for is in your profile.</p>
        )}
      </div>
    </div>
  )
}

export function Warnings({ p, go }: { p: Pick<ProgrammeRow, 'warnings'> & { id: string }; go?: (tab: TabKey) => void }) {
  if (!p.warnings.length) return null
  return (
    <ul className="space-y-2">
      {p.warnings.map((w) => (
        <li key={w.key} className="flex items-start gap-2 rounded-lg bg-warning/12 p-3 text-[13px]">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <span className="flex-1">{w.message}</span>
          {w.tab && go && <button type="button" onClick={() => go(w.tab as TabKey)} className="shrink-0 text-accent">Open</button>}
        </li>
      ))}
    </ul>
  )
}

export function ReadinessBlock({ p, go }: { p: Detail; go: (tab: TabKey) => void }) {
  return (
    <Block
      title="You have / You need"
      intro="Worked out from your profile, so nothing here is typed twice. Add something once in your profile and every programme sees it."
      aside={p.field_match === false ? 'Your field of study is not in this programme’s name' : undefined}
    >
      <Warnings p={p} go={go} />
      <FitList id={p.id} fit={p.fit} />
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
        <div className="space-y-3 text-[13px]">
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
          <button type="button" onClick={onClose} className="text-[13px] text-text-muted">Close</button>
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
      <p className="text-[13px] text-text-muted">Here is what usually follows. Nothing is changed until you apply; untick what you do not want.</p>
      <ul className="divide-y divide-border border-y border-border">
        {lines.map((l) => {
          const on = isOn(l)
          return (
            <li key={l.key} className="flex items-start gap-3 py-2 text-[13px]">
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
