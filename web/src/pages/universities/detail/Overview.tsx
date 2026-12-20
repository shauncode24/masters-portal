import { ArrowRight, Circle, Pencil } from 'lucide-react'
import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'
import { Link } from 'react-router'
import { countryName, termLabel } from '../../../lib/countries'
import { daysWords, formatDay, formatMoney, GPA_SCALES, parseDay, policyLabel, SETTLED } from '../../../lib/planner'
import { Warnings } from './Readiness'
import { empty, Message, type Detail } from './shared'
import type { TabKey } from '../tabs'

type Go = (tab: TabKey, sub?: string) => void

interface Todo {
  key: string
  text: string
  tab?: TabKey
  sub?: string
  edit?: boolean
  group?: keyof typeof GROUPS
}

const GROUPS = { in_progress: 'In progress', ready: 'Ready to submit', not_started: 'Not started', waiting: 'Waiting for someone else' } as const
const DATE_KIND: Record<string, string> = { opens_on: 'Milestone', decision_date: 'Decision' }

/** Whether the programme says what it asks. Document checks come from the checklist, not from it. */
export const requirementsEntered = (p: Detail) =>
  p.requirements.length > 0 || p.admission_checks.some((c) => !c.key.startsWith('doc:'))

/** The next steps listed for a programme; the header counts the same ones. */
export function openItems(p: Detail): Todo[] {
  const steps = p.next_actions.map((a, i) => ({ key: `step-${i}`, text: a.label, tab: a.tab as TabKey, sub: a.sub ?? undefined, edit: false, group: a.group }))
  return steps.length ? [...steps, ...todos(p).filter((t) => ['recheck', 'cost', 'budget'].includes(t.key))] : todos(p)
}

/** What is still open, from the figures on the page. Nothing here is a guess. */
function todos(p: Detail): Todo[] {
  const out: Todo[] = []
  const settled = SETTLED.includes(p.status)
  if (!p.deadline) out.push({ key: 'deadline', text: 'Add the application deadline.', edit: true })
  if (p.recheck) out.push({ key: 'recheck', text: 'You flagged the requirements for a recheck.', tab: 'admission', sub: 'yours' })
  if (!requirementsEntered(p)) out.push({ key: 'req', text: 'Enter the admission requirements to see whether you qualify.', tab: 'admission', sub: 'yours' })
  if (p.eligibility.not_met) out.push({ key: 'notmet', text: `${p.eligibility.not_met} requirement${p.eligibility.not_met === 1 ? ' is' : 's are'} not met by your profile.`, tab: 'admission', sub: p.admission_checks.some((c) => c.verdict === 'not_met') ? 'rules' : 'yours' })
  if (p.checks.length) out.push({ key: 'checks', text: `${p.checks.length} document or test result${p.checks.length === 1 ? ' is' : 's are'} missing from your profile.`, tab: 'admission', sub: 'yours' })
  if (!settled) {
    if (!p.documents.length) out.push({ key: 'nodocs', text: 'Make the document checklist.', tab: 'apply' })
    else if (p.documents_done < p.documents_total) out.push({ key: 'docs', text: `${p.documents_total - p.documents_done} document${p.documents_total - p.documents_done === 1 ? '' : 's'} not final yet.`, tab: 'apply' })
    if (p.recommenders_done < p.recommenders_total) out.push({ key: 'lor', text: `${p.recommenders_total - p.recommenders_done} recommendation letter${p.recommenders_total - p.recommenders_done === 1 ? '' : 's'} still to arrive.`, tab: 'apply', sub: 'letters' })
    if (p.fee_amount && p.fee_status === 'unpaid') out.push({ key: 'fee', text: 'The application fee is not paid.', tab: 'apply', sub: 'portal' })
  }
  if (p.cost?.missing.length) out.push({ key: 'cost', text: `Costs are incomplete: ${p.cost.missing.join(', ')}.`, tab: 'money' })
  if (p.cost?.within_budget === false) out.push({ key: 'budget', text: 'The estimated cost is over your budget.', tab: 'money' })
  return out
}

const shortDay = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(parseDay(iso))

function Column({ label, big, sub, children }: { label: string; big: ReactNode; sub?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0 p-6">
      <p className="text-compact text-text-muted">{label}</p>
      <p className="mt-1 font-serif text-xl font-medium tracking-tight">{big}</p>
      <p className="min-h-5 text-compact text-text-muted">{sub}</p>
      <dl className="mt-4">{children}</dl>
      <Empty>{children}</Empty>
    </div>
  )
}

type FactProps = { k: string; v: ReactNode; edit: string; tone?: string }

/** The facts with no value, named together so that they do not bury the ones that have one. */
function Empty({ children }: { children: ReactNode }) {
  const empty = Children.toArray(children)
    .flat()
    .filter((c): c is ReactElement<FactProps> => isValidElement(c) && c.type === Fact && !(c.props as FactProps).v)
  if (!empty.length) return null
  return (
    <p className="border-t border-border pt-2.5 text-compact text-text-muted">
      Not added:{' '}
      {empty.map((c, i) => (
        <Fragment key={c.props.k}>
          {i > 0 && ', '}
          <Link to={c.props.edit} className="underline decoration-dashed underline-offset-4">{c.props.k}</Link>
        </Fragment>
      ))}
    </p>
  )
}

function Fact({ k, v, tone = '' }: FactProps) {
  if (!v) return null
  return (
    <div className="flex items-baseline justify-between gap-4 border-t border-border py-2.5 text-compact">
      <dt className="shrink-0 text-text-muted">{k}</dt>
      <dd className={`min-w-0 text-right font-medium break-words ${tone}`}>
        {v}
      </dd>
    </div>
  )
}

function Facts({ p }: { p: Detail }) {
  const de = p.university.country === 'de'
  const edit = `/universities/${p.id}/edit`
  const settled = SETTLED.includes(p.status)
  const money = (v: string | null | undefined, cur = p.tuition_currency) => (v == null || v === '' ? null : formatMoney(v, cur))
  const scale = GPA_SCALES.find((g) => g.value === p.gpa_scale)?.label
  const tests = p.requirements.filter((r) => r.kind === 'test')
  const month = de && p.intake_term ? ({ winter: 'October', summer: 'April' } as Record<string, string>)[p.intake_term] : undefined
  const per = { year: 'per year', semester: 'per semester', total: 'for the whole programme' }[p.tuition_period]
  const free = p.tuition_amount !== null && Number(p.tuition_amount) === 0
  const missing = [
    p.living_cost_monthly == null && 'living cost',
    !p.internship_option && 'internship',
    !p.deadline && 'deadline',
    p.tuition_amount == null && 'tuition',
  ].filter(Boolean)
  const soon = p.days_left !== null && p.days_left <= 60 && !settled
  return (
    <section className="rounded-2xl border border-border bg-surface">
      <header className="flex flex-wrap items-baseline justify-between gap-3 border-b border-border px-6 py-4">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="font-serif text-lg font-medium">Programme facts</h2>
          {missing.length > 0 && <span className="text-xs text-warning">{missing.length} key {missing.length === 1 ? 'fact' : 'facts'} not entered: {missing.join(', ')}</span>}
        </div>
        <Link to={edit} className="inline-flex items-center gap-1 text-compact text-accent"><Pencil aria-hidden className="size-3.5" /> Edit</Link>
      </header>
      <div className="grid divide-y divide-border md:grid-cols-2 md:divide-y-0 xl:grid-cols-4 xl:divide-x">
        <Column
          label="The programme"
          big={p.intake_term && p.intake_year ? `${termLabel(p.intake_term, p.university.country)} ${p.intake_year}` : '—'}
          sub={[month && `Starts ${month}`, p.duration_months && `${p.duration_months} months`].filter(Boolean).join(' · ')}
        >
          <Fact k="Degree" v={p.degree} edit={edit} />
          <Fact k="Language" v={p.language} edit={edit} />
          <Fact k="Credits" v={p.credits ? `${Number(p.credits)} ${p.credit_unit === 'ects' ? 'ECTS' : 'credit hours'}` : null} edit={edit} />
          <Fact k="Subject" v={[p.discipline, p.specialization].filter(Boolean).join(' · ')} edit={edit} />
          <Fact k="Location" v={[p.university.city, countryName(p.university.country)].filter(Boolean).join(', ')} edit={edit} />
          <Fact k="Ranking" v={p.university.ranking ? `#${p.university.ranking}` : null} edit={edit} />
          <Fact k="Thesis or project" v={p.thesis_requirement ? { thesis: 'Thesis', project: 'Project', either: 'Thesis or project', none: 'Neither' }[p.thesis_requirement] : null} edit={edit} />
          <Fact k="Internship" v={p.internship_option ? { required: 'Required', optional: 'Possible', none: 'Not offered' }[p.internship_option] : null} edit={`/universities/${p.id}?tab=fit`} />
        </Column>
        <Column label="What they ask for" big={p.min_gpa ? Number(p.min_gpa) : '—'} sub={`Minimum grade${scale ? ` · ${scale}` : ''}`}>
          {tests.map((r) => (
            <Fact
              key={r.id}
              k={r.test_name ?? r.label}
              v={[
                r.min_value != null && Number(r.min_value),
                ...Object.entries(r.section_mins ?? {}).map(([part, v]) => `${part} ${v}`),
                r.section_min && `each ${Number(r.section_min)}`,
              ].filter(Boolean).join(', ') || 'Asked'}
              edit={edit}
            />
          ))}
          {(p.gre_policy || !tests.some((r) => r.test_name === 'GRE')) && <Fact k="GRE" v={p.gre_policy ? policyLabel(p.gre_policy) : null} edit={edit} />}
          {(p.gmat_policy || !tests.some((r) => r.test_name === 'GMAT')) && <Fact k="GMAT" v={p.gmat_policy ? policyLabel(p.gmat_policy) : null} edit={edit} />}
          {de && <Fact k="APS certificate" v={p.aps_required == null ? null : p.aps_required ? 'Required' : 'Not required'} edit={edit} />}
          <Fact k="Work experience" v={p.work_experience_months == null ? null : p.work_experience_months === 0 ? 'None' : `${p.work_experience_months} months`} edit={edit} />
          {p.background_note && <p className="border-t border-border pt-2.5 text-compact text-text-muted">Background: {p.background_note}</p>}
        </Column>
        <Column label="Costs" big={free ? 'None' : (money(p.tuition_amount) ?? '—')} sub={p.tuition_amount !== null ? `Tuition ${per}` : undefined}>
          <Fact k={de ? 'Semester contribution' : 'Fees per semester'} v={money(p.semester_contribution)} edit={edit} />
          <Fact k="Living cost" v={money(p.living_cost_monthly) && `${money(p.living_cost_monthly)} / month`} edit={edit} />
          <Fact k="Application fee" v={p.fee_status === 'waived' ? 'Waived' : p.fee_amount ? `${formatMoney(p.fee_amount, p.fee_currency)} · ${p.fee_status === 'paid' ? 'Paid' : 'Not paid'}` : null} edit={edit} />
          <Fact k={de ? 'Blocked account' : 'Proof of funds'} v={money(p.funds_proof_amount)} edit={edit} />
          <Fact k="Scholarships" v={p.funding.map((f) => f.name).join(', ')} edit={`/universities/${p.id}?tab=money`} />
        </Column>
        <Column
          label="Applying"
          big={p.portal_name ?? (p.route === 'direct' ? 'The university' : 'uni-assist')}
          sub={p.portal_url && <a href={p.portal_url} target="_blank" rel="noreferrer" className="text-accent">Open the portal ↗</a>}
        >
          <Fact k="Opens" v={p.opens_on && formatDay(p.opens_on)} edit={edit} />
          <Fact k="Deadline" v={p.deadline && formatDay(p.deadline)} edit={edit} tone={soon ? 'text-warning' : ''} />
          <Fact k="Documents due" v={p.document_deadline && formatDay(p.document_deadline)} edit={edit} />
          <Fact k="Letters due" v={p.lor_deadline && formatDay(p.lor_deadline)} edit={edit} />
          <Fact k="Decision expected" v={p.decision_date && formatDay(p.decision_date)} edit={edit} />
        </Column>
      </div>
      {p.notes && (
        <div className="flex gap-6 border-t border-border px-6 py-4 text-compact">
          <span className="w-20 shrink-0 text-text-muted">Your notes</span>
          <p className="min-w-0 whitespace-pre-wrap">{p.notes}</p>
        </div>
      )}
    </section>
  )
}

function Readiness({ p, go }: { p: Detail; go: Go }) {
  const e = p.eligibility
  const need = p.fit.need
  const have = p.fit.have.length
  const total = need.length + e.verify + have
  const share = (n: number) => `${total ? (n / total) * 100 : 0}%`
  const entered = requirementsEntered(p)
  const done = entered && !need.length && (have > 0 || e.total > 0)
  const href = (l: (typeof need)[number]) => l.to ?? `/universities/${p.id}${l.tab ? `?tab=${l.tab}${l.sub ? `&sub=${l.sub}` : ''}` : ''}`
  return (
    <section id="readiness" className="scroll-mt-20 space-y-4">
      <h2 className="font-serif text-lg font-medium">Your readiness</h2>
      <p className="text-compact text-text-muted">Having a file in your profile is not the same as being ready to submit.</p>
      <Warnings p={p} go={(tab) => go(tab)} />
      {total > 0 ? (
        <>
          <div aria-hidden className="flex h-2 overflow-hidden rounded-full bg-border">
            <span className="bg-danger" style={{ width: share(need.length) }} />
            <span className="bg-warning" style={{ width: share(e.verify) }} />
            <span className="bg-success" style={{ width: share(have) }} />
          </div>
          <dl className="grid grid-cols-3 gap-4">
            {[
              [need.length, 'to add', 'text-danger'],
              [e.verify, 'to verify', 'text-warning'],
              [have, 'in place', 'text-success'],
            ].map(([n, label, tone]) => (
              <div key={String(label)}>
                <dd className={`font-serif text-xl tabular-nums ${tone}`}>{n}</dd>
                <dt className="text-compact text-text-muted">{label}</dt>
              </div>
            ))}
          </dl>
          {done && <p className="text-compact font-medium text-success">Your profile currently satisfies all listed admission requirements.</p>}
          {!entered && (
            <p className="text-compact text-warning">
              Admission requirements are not entered, so only your documents are checked.{' '}
              <button type="button" onClick={() => go('admission', 'yours')} className="font-medium text-accent">Add the requirements</button>
            </p>
          )}
        </>
      ) : (
        <p className="text-compact text-text-muted">
          Nothing is listed to check yet.{' '}
          <button type="button" onClick={() => go('admission', 'yours')} className="font-medium text-accent">Add the requirements</button>
        </p>
      )}
      {need.length > 0 && (
        <ul className="border-t border-border">
          {need.map((l) => (
            <li key={l.key} className="flex items-start justify-between gap-4 border-b border-border py-3 text-compact">
              <span className="min-w-0">
                <span className="block text-sm font-medium">{l.label}</span>
                <span className="block text-text-muted">{l.key.startsWith('adm:doc:') ? 'Document' : 'Grades and tests'} · <Message text={l.message} /></span>
              </span>
              <Link to={href(l)} aria-label={`Fix ${l.label}`} className="shrink-0 text-accent">
                {l.key.startsWith('adm:doc:') ? 'Upload' : l.key.includes('test') ? 'Add new score' : 'Fix'}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {have > 0 && (
        <details>
          <summary className="flex min-h-9 cursor-pointer items-center text-xs font-medium text-text-muted">You have · {have}</summary>
          <ul className="flex flex-wrap gap-2 pt-1">
            {p.fit.have.map((l) => <li key={l.key} title={l.message} className="rounded-full bg-success/12 px-3 py-1 text-xs font-medium">{l.label}</li>)}
          </ul>
        </details>
      )}
    </section>
  )
}

export function OverviewTab({ p, go }: { p: Detail; go: Go }) {
  const items = openItems(p)
  const groups = p.next_actions.length
    ? (Object.keys(GROUPS) as (keyof typeof GROUPS)[])
        .map((key) => ({ key, title: GROUPS[key], rows: items.filter((t) => (t.group ?? 'not_started') === key) }))
        .filter((g) => g.rows.length)
    : [{ key: 'all', title: '', rows: items }]
  const upcoming = p.key_dates.filter((d) => d.days_left >= 0)
  const nearest = upcoming.find((d) => d.key === 'deadline') ?? upcoming.find((d) => !DATE_KIND[d.key])
  const row = 'flex min-h-12 w-full items-center gap-3 border-t border-border py-3 text-left text-sm hover:text-accent'
  return (
    <div className="space-y-8">
      <Facts p={p} />
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-16">
        <section className="min-w-0 space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-lg font-medium">Next steps</h2>
            {items.length > 0 && <span className="text-compact text-text-muted">{items.length} open</span>}
          </div>
          {items.length ? (
            groups.map((g) => (
              <div key={g.key} className="pt-2">
                {g.title && <h3 className="pb-2 text-compact text-text-muted">{g.title}</h3>}
                <ul>
                  {g.rows.map((t) => {
                    const inside = (
                      <>
                        <Circle aria-hidden className="size-5 shrink-0 text-border-strong" />
                        <span className="min-w-0 flex-1"><Message text={t.text} /></span>
                        <ArrowRight aria-hidden className="size-4 shrink-0 text-text-muted" />
                      </>
                    )
                    return (
                      <li key={t.key}>
                        {t.edit || (t.tab === 'overview' && !p.deadline) ? (
                          <Link to={`/universities/${p.id}/edit`} className={row}>{inside}</Link>
                        ) : t.tab && t.tab !== 'overview' ? (
                          <button type="button" onClick={() => go(t.tab!, t.sub)} className={row}>{inside}</button>
                        ) : (
                          <p className={row}>{inside}</p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))
          ) : (
            <p className="text-compact font-medium text-success">Nothing is open for this programme.</p>
          )}
        </section>

        <div className="min-w-0 space-y-10">
          <section className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-serif text-lg font-medium">Coming up</h2>
              <button type="button" onClick={() => go('progress', 'dates')} className="text-compact text-accent">All dates →</button>
            </div>
            {upcoming.length ? (
              <ul>
                {upcoming.slice(0, 4).map((d) => (
                  <li key={d.key + d.date} className="flex items-center gap-4 border-t border-border py-3 text-compact">
                    <span className="w-14 shrink-0 text-text-muted">{shortDay(d.date)}</span>
                    <span className="min-w-0 flex-1 text-sm">{d.label}</span>
                    {d === nearest ? (
                      <span className="rounded-full bg-warning/15 px-3 py-1 text-xs font-medium text-warning">{daysWords(d.days_left)}</span>
                    ) : (
                      <span className="text-text-muted">{daysWords(d.days_left)}</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              empty(<>No dates ahead. <Link to={`/universities/${p.id}/edit`} className="font-medium text-accent">Add the deadlines</Link>.</>)
            )}
          </section>
          <Readiness p={p} go={go} />
        </div>
      </div>
    </div>
  )
}