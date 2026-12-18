// How a German programme's credit requirement stands, in a few words.
import { Link } from 'react-router'
import { useCreditSummaries, type Match, type Summary } from '../../../lib/credits'

export const OUTCOMES: Record<Match['outcome'], [string, 'success' | 'warning' | 'danger' | 'neutral']> = {
  no_rules: ['No rules yet', 'neutral'],
  cannot_tell: ['Cannot tell yet', 'warning'],
  sufficient: ['Looks sufficient', 'success'],
  sufficient_if_passed: ['Sufficient if you pass', 'success'],
  may_be_conditional: ['Short, may be conditional', 'warning'],
  short: ['Short', 'danger'],
  short_beyond_limit: ['Short beyond the limit', 'danger'],
}

const TEXT = { success: 'text-success', warning: 'text-warning', danger: 'text-danger', neutral: 'text-text-muted' }
const BAR = { success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', neutral: 'bg-border-strong' }

/** `credit` is null when no requirement has been entered for the programme. */
export function CreditStatus({ programmeId, credit }: { programmeId: string; credit: Summary | null }) {
  if (!credit) {
    return (
      <Link to={`/universities/${programmeId}?tab=credits`} className="relative z-10 text-[13px] text-accent underline">
        Add what it requires
      </Link>
    )
  }
  const [label, tone] = OUTCOMES[credit.outcome]
  const short = Number(credit.total_missing)
  return (
    <div className="min-w-0 space-y-1.5" title={credit.message}>
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
        <span className={`block h-full ${BAR[tone]}`} style={{ width: `${(credit.areas_met / credit.areas_total) * 100}%` }} />
      </div>
      <p className="text-xs text-text-muted">
        <span className={TEXT[tone]}>{label}</span> · {credit.areas_met}/{credit.areas_total} areas
        {short > 0 && ` · ${short} ECTS short`}
      </p>
    </div>
  )
}

export function CreditTile({ programmeId }: { programmeId: string }) {
  const query = useCreditSummaries(true)
  if (!query.data) return null
  return <CreditStatus programmeId={programmeId} credit={query.data.find((c) => c.programme_id === programmeId) ?? null} />
}
