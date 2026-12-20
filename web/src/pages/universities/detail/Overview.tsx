import { ChevronRight, CircleCheck, ExternalLink } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { countryName, termLabel } from '../../../lib/countries'
import { daysWords, formatDay, formatMoney, GPA_SCALES, periodLabel, policyLabel, SETTLED } from '../../../lib/planner'
import { ReadinessBlock } from './Readiness'
import { Block, empty, type Detail } from './shared'
import type { TabKey } from '../tabs'

interface Todo {
  key: string
  text: string
  tab?: TabKey
  edit?: boolean
  group?: keyof typeof GROUPS
}

const GROUPS = { in_progress: 'In progress', ready: 'Ready to submit', not_started: 'Not started', waiting: 'Waiting for someone else' } as const

const DATE_KIND: Record<string, string> = { opens_on: 'Milestone', decision_date: 'Decision' }

/** What is still open, from the figures on the page. Nothing here is a guess. */
function todos(p: Detail): Todo[] {
  const out: Todo[] = []
  const settled = SETTLED.includes(p.status)
  if (!p.deadline) out.push({ key: 'deadline', text: 'Add the application deadline.', edit: true })
  if (p.recheck) out.push({ key: 'recheck', text: 'You flagged the requirements for a recheck.', tab: 'admission' })
  if (!p.requirements.length && !p.admission_checks.length) out.push({ key: 'req', text: 'Enter the admission requirements to see whether you qualify.', tab: 'admission' })
  if (p.eligibility.not_met) out.push({ key: 'notmet', text: `${p.eligibility.not_met} requirement${p.eligibility.not_met === 1 ? ' is' : 's are'} not met by your profile.`, tab: 'admission' })
  if (p.checks.length) out.push({ key: 'checks', text: `${p.checks.length} document or test result${p.checks.length === 1 ? ' is' : 's are'} missing from your profile.`, tab: 'admission' })
  if (!settled) {
    if (!p.documents.length) out.push({ key: 'nodocs', text: 'Make the document checklist.', tab: 'apply' })
    else if (p.documents_done < p.documents_total) out.push({ key: 'docs', text: `${p.documents_total - p.documents_done} document${p.documents_total - p.documents_done === 1 ? '' : 's'} not final yet.`, tab: 'apply' })
    if (p.recommenders_done < p.recommenders_total) out.push({ key: 'lor', text: `${p.recommenders_total - p.recommenders_done} recommendation letter${p.recommenders_total - p.recommenders_done === 1 ? '' : 's'} still to arrive.`, tab: 'apply' })
    if (p.fee_amount && p.fee_status === 'unpaid') out.push({ key: 'fee', text: 'The application fee is not paid.', tab: 'apply' })
  }
  if (p.cost?.missing.length) out.push({ key: 'cost', text: `Costs are incomplete: ${p.cost.missing.join(', ')}.`, tab: 'money' })
  if (p.cost?.within_budget === false) out.push({ key: 'budget', text: 'The estimated cost is over your budget.', tab: 'money' })
  return out
}

/** How many facts each group shows before "Show all details". */
const FIRST = 4

/** A heading with what is known under it; what is not known is named once, not shown as dashes. */
function Group({ title, rows, all, none }: { title: string; rows: [string, ReactNode][]; all: boolean; none?: ReactNode }) {
  const known = rows.filter(([, v]) => v)
  const unknown = rows.filter(([, v]) => !v).map(([k]) => (k === k.toUpperCase() ? k : k.toLowerCase()))
  return (
    <div className="min-w-0 space-y-2 rounded-lg bg-surface-muted p-3">
      <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">{title}</h3>
      {none && !known.length ? <p className="text-compact">{none}</p> : null}
      <dl className="space-y-2">
        {(all ? known : known.slice(0, FIRST)).map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 text-compact">
            <dt className="shrink-0 text-text-muted">{k}</dt>
            <dd className="min-w-0 text-right font-medium break-words">{v}</dd>
          </div>
        ))}
      </dl>
      {all && unknown.length > 0 && !(none && !known.length) && <p className="text-xs text-text-muted">You have not entered: {unknown.join(', ')}</p>}
    </div>
  )
}

function Glance({ p }: { p: Detail }) {
  const de = p.university.country === 'de'
  const money = (v: string | null | undefined, currency = p.tuition_currency) => (v == null ? null : formatMoney(v, currency))
  const tuition = money(p.tuition_amount)
  const scale = GPA_SCALES.find((g) => g.value === p.gpa_scale)?.label
  // Their minimum, never your score.
  const tests: [string, ReactNode][] = p.requirements.filter((r) => r.kind === 'test').map((r) => {
    const parts = Object.entries(r.section_mins ?? {}).map(([part, v]) => `${part} ${v}`)
    if (r.section_min) parts.push(`each part ${Number(r.section_min)}`)
    return [r.test_name ?? r.label, (
      <>
        {r.min_value != null ? `${Number(r.min_value)} overall` : parts.length ? 'No overall given' : 'Asked'}
        {parts.length > 0 && <span className="block text-xs font-normal text-text-muted">{parts.join(' · ')}</span>}
      </>
    )]
  })
  const day = (v: string | null | undefined) => (v ? formatDay(v) : null)
  const link = 'inline-flex items-center gap-1 text-accent'
  const external = (href: string, text: string) => (
    <a href={href} target="_blank" rel="noreferrer" className={link}>{text} <ExternalLink aria-hidden className="size-3" /></a>
  )
  const [all, setAll] = useState(false)
  return (
    <Block
      title="At a glance"
      aside={
        <span className="flex flex-wrap gap-3">
          {p.official_url && external(p.official_url, 'Programme page')}
          {p.university.website && external(p.university.website, 'University')}
          <Link to={`/universities/${p.id}/edit`} className="text-accent">Edit</Link>
        </span>
      }
    >
      <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-4">
        <Group all={all} title="The programme" rows={[
          ['Starts', p.intake_term && p.intake_year ? `${termLabel(p.intake_term, p.university.country)} ${p.intake_year}` : null],
          ['Duration', p.duration_months ? `${p.duration_months} months` : null],
          ['Language', p.language],
          ['Credits', p.credits ? `${p.credits} ${p.credit_unit === 'ects' ? 'ECTS' : 'credit hours'}` : null],
          ['Degree', p.degree],
          ['Department', p.department],
          ['Subject', [p.discipline, p.specialization].filter(Boolean).join(' · ')],
          ['Location', [p.university.city, countryName(p.university.country)].filter(Boolean).join(', ')],
          ['Ranking', p.university.ranking ? `#${p.university.ranking}` : null],
          ['Thesis or project', p.thesis_requirement ? { thesis: 'Thesis', project: 'Project', either: 'Thesis or project', none: 'Neither' }[p.thesis_requirement] : null],
          ['Internship', p.internship_option ? { required: 'Required', optional: 'Possible', none: 'Not offered' }[p.internship_option] : null],
        ]} />
        <Group all={all} title="They ask for" none={
          <>
            You have not entered what they ask for yet. Add their exam scores and grade from the official page with{' '}
            <Link to={`/universities/${p.id}/edit`} className="text-accent">Edit</Link>.
          </>
        } rows={[
          ['Minimum grade', p.min_gpa ? `${p.min_gpa}${scale ? ` · ${scale}` : ''}` : null],
          ...(tests.length ? tests : ([['Exam scores', null]] as [string, ReactNode][])),
          ...(p.gre_policy ? ([['GRE rule', policyLabel(p.gre_policy)]] as [string, ReactNode][])
            : tests.some(([n]) => n === 'GRE') ? [] : ([['GRE', null]] as [string, ReactNode][])),
          ...(p.gmat_policy ? ([['GMAT rule', policyLabel(p.gmat_policy)]] as [string, ReactNode][])
            : tests.some(([n]) => n === 'GMAT') ? [] : ([['GMAT', null]] as [string, ReactNode][])),
          ...(de ? ([['APS', p.aps_required == null ? null : p.aps_required ? 'Required' : 'Not required']] as [string, ReactNode][]) : []),
          ['Work experience', p.work_experience_months != null ? `${p.work_experience_months} months` : null],
          // Free text is shown only when it was written; empty, it is not worth naming.
          ...([['Background', p.background_note], ['Test notes', p.test_note]] as [string, string | null][]).filter(([, v]) => v),
        ]} />
        <Group all={all} title="Costs" rows={[
          ['Tuition', tuition ? (Number(p.tuition_amount) === 0 ? 'None' : `${tuition} ${periodLabel(p.tuition_period)}`) : null],
          [de ? 'Semester contribution' : 'Fees per semester', money(p.semester_contribution)],
          ['Living per month', money(p.living_cost_monthly)],
          ['Application fee', p.fee_status === 'waived' ? 'Waived' : p.fee_amount ? `${formatMoney(p.fee_amount, p.fee_currency)} · ${p.fee_status === 'paid' ? 'paid' : 'not paid'}` : null],
          [de ? 'Blocked account' : 'Proof of funds', money(p.funds_proof_amount)],
          ['Scholarships', p.funding.length ? p.funding.map((f) => f.name).join(', ') : null],
        ]} />
        <Group all={all} title="Applying" rows={[
          ['Deadline', day(p.deadline)],
          ['Documents due', day(p.document_deadline)],
          ['Through', p.portal_name ?? (p.route === 'direct' ? 'The university' : 'uni-assist')],
          ['Portal', p.portal_url ? external(p.portal_url, 'Open') : null],
          ['Opens', day(p.opens_on)],
          ['Letters due', day(p.lor_deadline)],
          ['Decision', day(p.decision_date)],
        ]} />
      </div>
      <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="min-h-9 text-compact font-medium text-accent">
        {all ? 'Show less' : 'Show all details'}
      </button>
      {all && p.notes && (
        <p className="whitespace-pre-wrap border-l-2 border-border-strong pl-3 text-compact text-text-muted">{p.notes}</p>
      )}
    </Block>
  )
}

/** The dates on one line down the side, one stop per day, the next deadline filled in. */
function Dates({ p }: { p: Detail }) {
  const [past, setPast] = useState(false)
  // The first date still ahead that is a deadline: the one to plan around.
  const nearest = p.key_dates.find((d) => d.days_left >= 0 && !DATE_KIND[d.key])
  const gone = p.key_dates.filter((d) => d.days_left < 0).length
  const days = new Map<string, Detail['key_dates']>()
  for (const d of p.key_dates) {
    if (past || d.days_left >= 0) days.set(d.date, [...(days.get(d.date) ?? []), d])
  }
  return (
    <Block title="Dates">
      {p.key_dates.length ? (
        <>
          {gone > 0 && (
            <button type="button" aria-expanded={past} onClick={() => setPast(!past)} className="min-h-9 text-xs font-medium text-accent">
              {past ? 'Hide' : 'Show'} {gone} past {gone === 1 ? 'date' : 'dates'}
            </button>
          )}
          <ol className="ml-2 border-l border-border-strong">
            {[...days].map(([date, rows]) => {
              const next = !!nearest && rows.includes(nearest)
              const left = rows[0].days_left
              return (
                <li key={date} className="relative pb-4 pl-4 last:pb-0">
                  <span aria-hidden className={`absolute top-1 -left-[6.5px] size-3 rounded-full border-2 ${next ? 'border-accent bg-accent' : left < 0 ? 'border-border-strong bg-border-strong' : 'border-border-strong bg-surface'}`} />
                  <p className={`text-compact tabular-nums ${next ? 'font-semibold' : 'font-medium'} ${left < 0 ? 'text-text-muted' : ''}`}>
                    {formatDay(date)}
                    <span className={`ml-2 text-xs font-normal ${left >= 0 && left <= 14 ? 'text-danger' : 'text-text-muted'}`}>{daysWords(left)}</span>
                  </p>
                  {rows.map((d) => (
                    <p key={d.key} className={`text-compact ${left < 0 ? 'text-text-muted' : ''}`}>
                      {d.label}
                      {(d === nearest || DATE_KIND[d.key]) && (
                        <span className="text-xs text-text-muted"> · {d === nearest ? 'next deadline' : DATE_KIND[d.key].toLowerCase()}</span>
                      )}
                    </p>
                  ))}
                </li>
              )
            })}
          </ol>
        </>
      ) : (
        empty(<>No dates yet. <Link to={`/universities/${p.id}/edit`} className="font-medium text-accent">Add the deadlines</Link> and each one appears in the calendar.</>)
      )}
    </Block>
  )
}

export function OverviewTab({ p, go }: { p: Detail; go: (tab: TabKey) => void }) {
  // While the application is open the server orders what is left; money and rechecks are added here.
  const steps = p.next_actions.map((a, i) => ({ key: `step-${i}`, text: a.label, tab: a.tab as TabKey, edit: false, group: a.group }))
  const items: Todo[] = steps.length
    ? [...steps, ...todos(p).filter((t) => ['recheck', 'cost', 'budget'].includes(t.key))]
    : todos(p)
  const [every, setEvery] = useState(false)
  const shown = every ? items : items.slice(0, 3)
  // Without server steps (a sent application) the list is short and needs no headings.
  const groups = steps.length
    ? (Object.keys(GROUPS) as (keyof typeof GROUPS)[])
        .map((key) => ({ key, title: GROUPS[key], rows: shown.filter((t) => (t.group ?? 'not_started') === key) }))
        .filter((g) => g.rows.length)
    : [{ key: 'all', title: '', rows: shown }]
  const row = 'flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-left text-compact hover:border-accent'
  return (
    <div className="space-y-6">
      <Glance p={p} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-6">
          <div id="readiness" className="scroll-mt-20">
            <ReadinessBlock p={p} go={go} />
          </div>
          <Block title="What to do next" aside={items.length ? `${items.length} open` : undefined}>
            {items.length ? (
              <div className="space-y-4">
                {groups.map((g) => (
                  <div key={g.key} className="space-y-2">
                    {g.title && <h3 className="text-xs font-medium text-text-muted">{g.title}</h3>}
                    <ul className="grid gap-2 lg:grid-cols-2">
                      {g.rows.map((t) => {
                        const inside = (
                          <>
                            <span className="line-clamp-2 min-w-0" title={t.text}>{t.text}</span>
                            <ChevronRight aria-hidden className="size-4 shrink-0 text-text-muted" />
                          </>
                        )
                        return (
                          <li key={t.key} className="flex">
                            {t.edit || (t.tab === 'overview' && !p.deadline) ? (
                              <Link to={`/universities/${p.id}/edit`} className={row}>{inside}</Link>
                            ) : t.tab && t.tab !== 'overview' ? (
                              <button type="button" onClick={() => go(t.tab!)} className={row}>{inside}</button>
                            ) : (
                              <p className="px-3 py-2 text-compact">{t.text}</p>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                ))}
                {items.length > 3 && (
                  <button type="button" aria-expanded={every} onClick={() => setEvery(!every)} className="min-h-9 text-compact font-medium text-accent">
                    {every ? 'Show the first three' : `Show all ${items.length}`}
                  </button>
                )}
              </div>
            ) : (
              <p className="flex items-center gap-2 text-compact text-success">
                <CircleCheck aria-hidden className="size-4" /> Nothing is open for this programme.
              </p>
            )}
          </Block>
        </div>
        <Dates p={p} />
      </div>
    </div>
  )
}
