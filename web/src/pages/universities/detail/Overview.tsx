import { CircleAlert, CircleCheck, ExternalLink } from 'lucide-react'
import { Link } from 'react-router'
import { termLabel } from '../../../lib/countries'
import { daysWords, formatDay, formatMoney, periodLabel, SETTLED } from '../../../lib/planner'
import { ReadinessBlock } from './Readiness'
import { Block, empty, Facts, type Detail } from './shared'
import type { TabKey } from '../tabs'

interface Todo {
  key: string
  text: string
  tab?: TabKey
  edit?: boolean
}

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

export function OverviewTab({ p, go }: { p: Detail; go: (tab: TabKey) => void }) {
  // While the application is open the server orders what is left; money and rechecks are added here.
  const steps = p.next_actions.map((a, i) => ({ key: `step-${i}`, text: a.label, tab: a.tab as TabKey, edit: false }))
  const items: Todo[] = steps.length
    ? [...steps, ...todos(p).filter((t) => ['recheck', 'cost', 'budget'].includes(t.key))]
    : todos(p)
  const start = p.intake_term && p.intake_year ? `${termLabel(p.intake_term, p.university.country)} ${p.intake_year}` : null
  const tuition = formatMoney(p.tuition_amount, p.tuition_currency)
  return (
    <div className="space-y-6">
      <div id="readiness" className="scroll-mt-20">
        <ReadinessBlock p={p} go={go} />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Block title="What to do next" aside={items.length ? `${items.length} open` : undefined}>
          {items.length ? (
            <ul className="divide-y divide-border border-y border-border">
              {items.map((t) => (
                <li key={t.key} className="flex items-start gap-2 py-2 text-[13px]">
                  <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                  <span className="flex-1">{t.text}</span>
                  {t.edit || (t.tab === 'overview' && !p.deadline) ? (
                    <Link to={`/universities/${p.id}/edit`} className="shrink-0 text-accent">Add</Link>
                  ) : (
                    t.tab && t.tab !== 'overview' && <button type="button" onClick={() => go(t.tab!)} className="shrink-0 text-accent">Open</button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 text-[13px] text-success">
              <CircleCheck aria-hidden className="size-4" /> Nothing is open for this programme.
            </p>
          )}
        </Block>

        <Block title="Dates">
          {p.key_dates.length ? (
            <ol className="divide-y divide-border border-y border-border">
              {p.key_dates.map((d) => (
                <li key={d.key} className="flex items-baseline justify-between gap-3 py-2 text-[13px]">
                  <span>{d.label}</span>
                  <span className="text-right">
                    <span className="tabular-nums">{formatDay(d.date)}</span>
                    <span className={`block text-xs ${d.days_left < 0 ? 'text-text-muted' : d.days_left <= 14 ? 'text-danger' : 'text-text-muted'}`}>
                      {daysWords(d.days_left)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            empty('No dates yet. Add the deadlines with Edit; each one appears in the calendar.')
          )}
        </Block>
      </div>

      <Block
        title="At a glance"
        aside={
          <span className="flex gap-3">
            {p.official_url && <a href={p.official_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent">Programme page <ExternalLink aria-hidden className="size-3" /></a>}
            {p.university.website && <a href={p.university.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent">University <ExternalLink aria-hidden className="size-3" /></a>}
          </span>
        }
      >
        <Facts
          rows={[
            ['Degree', p.degree],
            ['Department', p.department],
            ['Discipline', p.discipline],
            ['Specialization', p.specialization],
            ['Duration', p.duration_months ? `${p.duration_months} months` : null],
            ['Language', p.language],
            ['Starts', start],
            ['Credits', p.credits ? `${p.credits} ${p.credit_unit === 'ects' ? 'ECTS' : 'credit hours'}` : null],
            ['Tuition', tuition ? (Number(p.tuition_amount) === 0 ? 'None' : `${tuition} ${periodLabel(p.tuition_period)}`) : null],
            ['How you apply', p.portal_name ?? (p.route === 'direct' ? 'Direct' : 'uni-assist')],
            ['Location', [p.university.city, p.university.country === 'de' ? 'Germany' : 'United States'].filter(Boolean).join(', ')],
            ['Thesis or project', p.thesis_requirement ? { thesis: 'Thesis', project: 'Project', either: 'Thesis or project', none: 'Neither' }[p.thesis_requirement] : null],
          ]}
        />
        {p.notes && <p className="whitespace-pre-wrap text-[13px] text-text-muted">{p.notes}</p>}
      </Block>
    </div>
  )
}
