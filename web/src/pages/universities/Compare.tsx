import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { headButton, PageHead } from '../../components/layout'
import { EligibilityBar, StatusPill, VerdictLabel } from '../../components/planner'
import { Button, ErrorState, Loading } from '../../components/ui'
import { termLabel } from '../../lib/countries'
import {
  formatDay, formatMoney, GPA_SCALES, periodLabel, policyLabel, SETTLED, useCompare, useProgrammes, type ProgrammeDetail,
} from '../../lib/planner'

const missing = <span className="text-compact text-warning">Not added</span>

/** Requirements line up when they ask for the same thing. */
const requirementKey = (r: ProgrammeDetail['requirements'][number]) =>
  `${r.kind}:${(r.kind === 'test' ? r.test_name : r.kind === 'document' ? r.document_slot : r.label)?.toLowerCase().trim()}`

/** Choosing right here, when the page was opened without a selection. */
function Picker() {
  const programmes = useProgrammes()
  const navigate = useNavigate()
  const [picked, setPicked] = useState<string[]>([])
  if (programmes.error) return <ErrorState error={programmes.error} onRetry={() => void programmes.refetch()} />
  if (!programmes.data) return <Loading />
  const list = programmes.data.programmes
  return (
    <div className="max-w-xl space-y-3">
      <p className="text-compact text-text-muted">
        {list.length < 2 ? 'Add at least two programmes to compare them.' : 'Pick two to four programmes.'}
      </p>
      <ul className="divide-y divide-border border-y border-border">
        {list.map((p) => (
          <li key={p.id}>
            <label className="flex min-h-11 items-center gap-3 py-2 text-compact">
              <input
                type="checkbox"
                className="size-4 accent-accent"
                checked={picked.includes(p.id)}
                disabled={!picked.includes(p.id) && picked.length >= 4}
                onChange={() => setPicked((l) => (l.includes(p.id) ? l.filter((x) => x !== p.id) : [...l, p.id]))}
              />
              {p.university.name} · {p.name}
            </label>
          </li>
        ))}
      </ul>
      <Button disabled={picked.length < 2} onClick={() => void navigate(`/universities/compare?ids=${picked.join(',')}`)}>
        Compare
      </Button>
    </div>
  )
}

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
        <Picker />
      </div>
    )
  }
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />

  const list = query.data
  const requirements = new Map<string, string>()
  for (const p of list) for (const r of p.requirements) if (!requirements.has(requirementKey(r))) requirements.set(requirementKey(r), r.label)

  const rows: { title: string; cell: (p: ProgrammeDetail) => React.ReactNode }[] = [
    { title: 'Stage', cell: (p) => <StatusPill status={p.status} outcome={p.outcome} /> },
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
    { title: 'Starts', cell: (p) => (p.intake_term && p.intake_year ? `${termLabel(p.intake_term, p.university.country)} ${p.intake_year}` : missing) },
    { title: 'Duration', cell: (p) => (p.duration_months ? `${p.duration_months} months` : missing) },
    { title: 'Language', cell: (p) => p.language ?? missing },
    { title: 'Route', cell: (p) => (p.route === 'direct' ? 'Direct' : 'uni-assist') },
    { title: 'Degree', cell: (p) => [p.degree, p.department].filter(Boolean).join(' · ') || missing },
    { title: 'Credits', cell: (p) => (p.credits ? `${p.credits} ${p.credit_unit === 'ects' ? 'ECTS' : 'credit hours'}` : missing) },
    {
      title: 'Minimum grade',
      cell: (p) => (p.min_gpa ? `${p.min_gpa} · ${GPA_SCALES.find((g) => g.value === p.gpa_scale)?.label ?? ''}` : missing),
    },
    { title: 'GRE', cell: (p) => policyLabel(p.gre_policy) },
    { title: 'GMAT', cell: (p) => policyLabel(p.gmat_policy) },
    ...(list.some((p) => p.university.country === 'de')
      ? [{ title: 'APS certificate', cell: (p: ProgrammeDetail) => (p.aps_required === null ? missing : p.aps_required ? 'Required' : 'Not required') }]
      : []),
    { title: 'Thesis or project', cell: (p) => p.thesis_requirement ?? missing },
    { title: 'Internship', cell: (p) => p.internship_option ?? missing },
    {
      title: 'Estimated cost',
      cell: (p) =>
        p.cost && Number(p.cost.total) > 0 ? (
          <span className="tabular-nums">
            {formatMoney(p.cost.net, p.cost.currency)}
            {p.cost.missing.length > 0 && <span className="block text-xs text-warning">Missing {p.cost.missing.join(', ')}</span>}
            {p.cost.within_budget === false && <span className="block text-xs text-danger">Over budget</span>}
          </span>
        ) : missing,
    },
    {
      title: 'Funding awarded',
      cell: (p) => (p.cost && Number(p.cost.funding) > 0 ? formatMoney(p.cost.funding, p.cost.currency) : '—'),
    },
    { title: 'Documents', cell: (p) => (p.documents_total ? `${p.documents_done} of ${p.documents_total} final` : missing) },
    { title: 'Letters', cell: (p) => (p.recommenders_total ? `${p.recommenders_done} of ${p.recommenders_total} received` : '—') },
    { title: 'Eligibility', cell: (p) => <EligibilityBar eligibility={p.eligibility} /> },
    {
      title: 'Requirements met',
      cell: (p) => (p.eligibility.total ? `${p.eligibility.met} of ${p.eligibility.total} (${p.eligibility.not_met} not met)` : missing),
    },
    { title: 'You still need', cell: (p) => (p.fit.need.length ? <span className="text-warning">{p.fit.need.length}: {p.fit.need.slice(0, 2).map((n) => n.label).join(', ')}</span> : <span className="text-success">Nothing</span>) },
    { title: 'Warnings', cell: (p) => (p.warnings.length ? <span className="text-warning">{p.warnings.map((w) => w.message).join(' ')}</span> : '—') },
    { title: 'Matches my field', cell: (p) => (p.field_match === null ? '—' : p.field_match ? 'Yes' : 'No') },
    { title: 'Profile gaps', cell: (p) => (p.checks.length ? <span className="text-danger">{p.checks.length} to fix</span> : <span className="text-success">Nothing missing</span>) },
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
                  <Link to={`/universities/${p.id}`} className="block text-base font-medium hover:underline">{p.name}</Link>
                  <span className="block text-compact text-text-muted">{p.university.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.title} className="border-b border-border align-top">
                <th scope="row" className="sticky left-0 bg-background py-3 pr-4 text-compact font-normal text-text-muted">{row.title}</th>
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
                <th scope="row" className="sticky left-0 bg-background py-3 pr-4 text-compact font-normal text-text-muted">{label}</th>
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
