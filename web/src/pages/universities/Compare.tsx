import { Link, useSearchParams } from 'react-router'
import { headButton, PageHead } from '../../components/layout'
import { EligibilityBar, StatusPill, VerdictLabel } from '../../components/planner'
import { ErrorState, Loading } from '../../components/ui'
import { termName } from '../../lib/countries'
import {
  formatDay, formatMoney, periodLabel, SETTLED, useCompare, type ProgrammeDetail,
} from '../../lib/planner'

const missing = <span className="text-[13px] text-warning">Not added</span>

/** Requirements line up when they ask for the same thing. */
const requirementKey = (r: ProgrammeDetail['requirements'][number]) =>
  `${r.kind}:${(r.kind === 'test' ? r.test_name : r.kind === 'document' ? r.document_slot : r.label)?.toLowerCase().trim()}`

export function Compare() {
  const [params] = useSearchParams()
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean).slice(0, 4)
  const query = useCompare(ids)

  const head = (
    <PageHead
      eyebrow={<Link to="/universities" className="text-accent">← Universities</Link>}
      title="Compare programmes"
      note="Eligibility comes only from the requirements you have entered. Missing data is highlighted, never guessed."
    >
      <Link to="/universities" className={headButton('outline')}>Change selection</Link>
    </PageHead>
  )

  if (ids.length < 2) {
    return (
      <div className="space-y-6">
        {head}
        <p className="text-[13px] text-text-muted">Pick two to four programmes in the list, then choose Compare.</p>
      </div>
    )
  }
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />

  const list = query.data
  const requirements = new Map<string, string>()
  for (const p of list) for (const r of p.requirements) if (!requirements.has(requirementKey(r))) requirements.set(requirementKey(r), r.label)

  const rows: { title: string; cell: (p: ProgrammeDetail) => React.ReactNode }[] = [
    { title: 'Stage', cell: (p) => <StatusPill status={p.status} /> },
    {
      title: 'Deadline',
      cell: (p) =>
        p.deadline ? (
          <span>
            {formatDay(p.deadline)}
            {p.days_left !== null && !SETTLED.includes(p.status) && (
              <span className={`block text-xs ${p.days_left <= 35 ? 'text-danger' : 'text-text-muted'}`}>
                {p.days_left < 0 ? 'Passed' : `${p.days_left} days`}
              </span>
            )}
          </span>
        ) : missing,
    },
    {
      title: 'Tuition',
      cell: (p) => formatMoney(p.tuition_amount, p.tuition_currency)
        ? <span className="tabular-nums">{formatMoney(p.tuition_amount, p.tuition_currency)} {periodLabel(p.tuition_period)}</span>
        : missing,
    },
    { title: 'Intake', cell: (p) => (p.intake_term && p.intake_year ? `${termName(p.intake_term)} ${p.intake_year}` : missing) },
    { title: 'Duration', cell: (p) => (p.duration_months ? `${p.duration_months} months` : missing) },
    { title: 'Language', cell: (p) => p.language ?? missing },
    { title: 'Route', cell: (p) => (p.route === 'direct' ? 'Direct' : 'uni-assist') },
    { title: 'Eligibility', cell: (p) => <EligibilityBar eligibility={p.eligibility} /> },
    { title: 'Documents', cell: (p) => (p.checks.length ? <span className="text-danger">{p.checks.length} to fix</span> : <span className="text-success">Nothing missing</span>) },
    { title: 'Ready to submit', cell: (p) => (p.ready ? 'Yes' : 'Not yet') },
  ]

  return (
    <div className="space-y-6">
      {head}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border align-bottom">
              <th scope="col" className="sticky left-0 w-40 bg-background py-3 pr-4 text-xs font-medium text-text-muted">Criteria</th>
              {list.map((p) => (
                <th key={p.id} scope="col" className="min-w-48 px-3 py-3 font-normal">
                  <Link to={`/universities/${p.id}`} className="block text-[15px] font-medium hover:underline">{p.name}</Link>
                  <span className="block text-[13px] text-text-muted">{p.university.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.title} className="border-b border-border align-top">
                <th scope="row" className="sticky left-0 bg-background py-3 pr-4 text-[13px] font-normal text-text-muted">{row.title}</th>
                {list.map((p) => <td key={p.id} className="px-3 py-3">{row.cell(p)}</td>)}
              </tr>
            ))}
            {requirements.size > 0 && (
              <tr className="border-b border-border">
                <th scope="colgroup" colSpan={list.length + 1} className="py-3 text-left font-serif text-base font-medium">Requirements</th>
              </tr>
            )}
            {[...requirements].map(([key, label]) => (
              <tr key={key} className="border-b border-border align-top">
                <th scope="row" className="sticky left-0 bg-background py-3 pr-4 text-[13px] font-normal text-text-muted">{label}</th>
                {list.map((p) => {
                  const r = p.requirements.find((q) => requirementKey(q) === key)
                  return (
                    <td key={p.id} className="space-y-1 px-3 py-3">
                      {r ? (
                        <>
                          <VerdictLabel verdict={r.verdict} />
                          <span className="block text-xs text-text-muted">{r.message}</span>
                          <span className="block text-xs text-text-muted">Checked {formatDay(r.verified_on)}</span>
                        </>
                      ) : (
                        <VerdictLabel verdict="unspecified" />
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
