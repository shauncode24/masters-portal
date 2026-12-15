// Small pieces shared by the university and calendar screens.
import { CircleCheck, CircleHelp, CircleMinus, CircleX } from 'lucide-react'
import { Pill } from './layout'
import { stageName, type ProgrammeRow, type Status, type Verdict } from '../lib/planner'

const STATUS_TONE: Record<Status, 'neutral' | 'success' | 'accent' | 'warning'> = {
  interested: 'neutral',
  shortlisted: 'neutral',
  researching: 'neutral',
  preparing: 'success',
  submitted: 'accent',
  under_review: 'accent',
  decision: 'warning',
  archived: 'neutral',
}

export function StatusPill({ status }: { status: Status }) {
  return <Pill tone={STATUS_TONE[status]}>{stageName(status)}</Pill>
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
