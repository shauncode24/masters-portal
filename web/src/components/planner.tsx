// Small pieces shared by the university and calendar screens.
import { CircleCheck, CircleHelp, CircleMinus, CircleX } from 'lucide-react'
import { Pill } from './layout'
import { useState } from 'react'
import { stageLabel, type ProgrammeRow, type Status, type Verdict } from '../lib/planner'

const STATUS_TONE: Record<Status, 'neutral' | 'success' | 'accent' | 'warning'> = {
  interested: 'neutral',
  shortlisted: 'neutral',
  researching: 'neutral',
  preparing: 'success',
  submitted: 'accent',
  under_review: 'accent',
  decision: 'warning',
  enrolled: 'success',
  archived: 'neutral',
}

const OUTCOME_TONE = { admitted: 'success', waitlisted: 'warning', rejected: 'danger' } as const

/** The stage, or the decision itself once one has arrived. */
export function StatusPill({ status, outcome }: { status: Status; outcome?: ProgrammeRow['outcome'] }) {
  const tone = status === 'decision' && outcome ? OUTCOME_TONE[outcome] : STATUS_TONE[status]
  return <Pill tone={tone}>{stageLabel(status, outcome)}</Pill>
}

/** The university's logo, or its initials when there is no logo or it does not load. */
export function UniLogo({ name, url, size = 'md' }: { name: string; url?: string | null; size?: 'md' | 'lg' }) {
  const [failed, setFailed] = useState(false)
  // "University of" and the like would give most universities the same letters.
  const words = name.split(/\s+/).filter((w) => /^\p{L}/u.test(w))
  const telling = words.filter((w) => !/^(university|universität|of|the|and|at|for|für)$/i.test(w))
  const initials = (telling.length ? telling : words).slice(0, 3).map((w) => w[0].toUpperCase()).join('') || '?'
  const box = size === 'lg' ? 'size-14 text-lg' : 'size-11 text-sm'
  return url && !failed ? (
    <img
      src={url}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${box} shrink-0 rounded-xl border border-border bg-surface object-contain p-1`}
    />
  ) : (
    <span
      aria-hidden
      className={`${box} inline-flex shrink-0 items-center justify-center rounded-xl bg-surface-muted font-serif font-medium text-text-muted`}
    >
      {initials}
    </span>
  )
}

/** "3 of 5" with a thin bar; nothing at all when there is nothing to count. */
export function Meter({ label, done, total }: { label: string; done: number; total: number }) {
  if (!total) return <span className="text-xs text-text-muted">{label}: none added</span>
  return (
    <div className="min-w-0 space-y-1">
      <p className="flex justify-between gap-2 text-xs text-text-muted">
        <span>{label}</span>
        <span className="tabular-nums">{done} of {total}</span>
      </p>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
        <span className={`block h-full ${done === total ? 'bg-success' : 'bg-accent'}`} style={{ width: `${(done / total) * 100}%` }} />
      </div>
    </div>
  )
}

const VERDICTS: Record<Verdict, { label: string; icon: typeof CircleCheck; style: string }> = {
  met: { label: 'Meets', icon: CircleCheck, style: 'text-success' },
  not_met: { label: 'Does not meet', icon: CircleX, style: 'text-danger' },
  verify: { label: 'Needs verification', icon: CircleHelp, style: 'text-warning' },
  unspecified: { label: 'Not specified', icon: CircleMinus, style: 'text-text-muted' },
}

/** Icon and words together, so colour is never the only signal. */
export function VerdictLabel({ verdict }: { verdict: Verdict }) {
  const { label, icon: Icon, style } = VERDICTS[verdict]
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${style}`}>
      <Icon aria-hidden className="size-4 shrink-0" />
      {label}
    </span>
  )
}

/** Met, to verify and not met as parts of one bar, with the counts in words beneath. */
export function EligibilityBar({ eligibility }: { eligibility: ProgrammeRow['eligibility'] }) {
  const { met, verify, not_met, unspecified, total } = eligibility
  if (!total) return <span className="text-[13px] text-text-muted">No requirements yet</span>
  const share = (n: number) => `${(n / total) * 100}%`
  const parts = [`${met}/${total} met`]
  if (verify) parts.push(`${verify} to verify`)
  if (not_met) parts.push(`${not_met} not met`)
  if (unspecified) parts.push(`${unspecified} not specified`)
  return (
    <div className="min-w-0 space-y-1.5">
      <div aria-hidden className="flex h-1.5 overflow-hidden rounded-full bg-border">
        <span className="bg-success" style={{ width: share(met) }} />
        <span className="bg-warning" style={{ width: share(verify) }} />
        <span className="bg-danger" style={{ width: share(not_met) }} />
      </div>
      <p className="text-xs text-text-muted">{parts.join(' · ')}</p>
    </div>
  )
}

/** The days left, in the colour of how soon it is. */
export function DaysLeft({ days, settled }: { days: number | null; settled?: boolean }) {
  if (days === null || settled) return null
  const text = days < 0 ? 'Passed' : days === 0 ? 'Today' : `${days} days`
  return <span className={`block text-xs ${days <= 35 ? 'text-danger' : 'text-text-muted'}`}>{text}</span>
}
