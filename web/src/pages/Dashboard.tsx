import { Clock, FileUp, TriangleAlert, Wand2, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { headButton, PageHead, Pill, Progress } from '../components/layout'
import { buttonClass, ErrorState, Loading } from '../components/ui'
import { attention, type Attention } from '../lib/attention'
import { countryName, termName } from '../lib/countries'
import { formatMoney, useSummary as useFinanceSummary } from '../lib/finance'
import { resumeStep, useAccount } from '../lib/me'
import { formatDay, parseDay, STAGES, useSummary, type Summary } from '../lib/planner'
import { useProfile, type Profile } from '../lib/profile'

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0)

const dateLine = (country: string) =>
  `${new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())} · ${country}`

const ICONS: Record<Attention['kind'], LucideIcon> = {
  warning: TriangleAlert,
  upload: FileUp,
  clock: Clock,
  setup: Wand2,
}

function SectionTitle({ title, aside }: { title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-serif text-lg font-medium">{title}</h2>
      {aside && <span className="text-xs text-text-muted">{aside}</span>}
    </div>
  )
}

const KIND_META: Record<Summary['upcoming'][number]['kind'], string> = {
  task: 'Task',
  deadline: 'Application deadline',
  opens: 'Applications open',
  test: 'Test',
  offer: 'Offer reply',
  expense: 'Payment',
  letter: 'Recommendation letter',
  passport: 'Passport',
  intake: 'Term starts',
  visa: 'Visa and relocation',
}

/** A badge only where it says something: nothing for dates that are not something to get done. */
function Urgency({ kind, date, today }: { kind: Summary['upcoming'][number]['kind']; date: Date; today: Date }) {
  if (kind === 'intake' || kind === 'opens') return null
  // Rounded, so a clock change between the two midnights does not move a day.
  const days = Math.round((date.getTime() - today.getTime()) / 86_400_000)
  if (days < 0) return <Pill tone="danger">Overdue</Pill>
  if (days <= 7) return <Pill tone="warning">Due soon</Pill>
  return days <= 30 ? <Pill>Upcoming</Pill> : null
}

function ComingUp({ summary }: { summary?: Summary }) {
  // One list from the server: deadlines, tasks, tests, letters, passport, intake and visa dates.
  const planned = (summary?.upcoming ?? [])
    .map((item) => ({
      key: item.key,
      date: parseDay(item.date),
      title: item.title,
      kind: item.kind,
      meta: [...new Set([KIND_META[item.kind], item.subtitle].filter(Boolean))].join(' · '),
    }))
  const items = planned.sort((a, b) => a.date.getTime() - b.date.getTime())
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const months = new Map<string, typeof items>()
  for (const item of items.slice(0, 7)) {
    const month = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(item.date)
    months.set(month, [...(months.get(month) ?? []), item])
  }

  return (
    <section className="space-y-3">
      <SectionTitle title="Coming up" aside={`${items.length} ${items.length === 1 ? 'item' : 'items'}`} />
      {items.length ? (
        <div className="border-t border-border">
          {[...months].map(([month, list]) => (
            <div key={month} className="border-b border-border py-3">
              <p className="mb-2 text-xs text-text-muted">{month}</p>
              <ul className="space-y-3">
                {list.map((item) => (
                  <li key={item.key} className="flex items-center gap-4">
                    <span className="w-9 shrink-0 text-center leading-tight">
                      <span className="block font-serif text-lg">{item.date.getDate()}</span>
                      <span className="block text-xs text-text-muted">
                        {new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(item.date)}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-compact font-medium">{item.title}</span>
                      <span className="block text-xs text-text-muted">{item.meta}</span>
                    </span>
                    <Urgency kind={item.kind} date={item.date} today={today} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="border-t border-border pt-3 text-compact text-text-muted">
          Nothing dated yet. Deadlines, tasks, test and passport dates show here.
        </p>
      )}
      {items.length > 7 && (
        <Link to="/calendar" className="inline-block text-xs font-medium text-accent">
          View all {items.length} in the calendar →
        </Link>
      )}
    </section>
  )
}

const PIPELINE: Summary['pipeline'][number]['status'][] = [
  'interested', 'shortlisted', 'researching', 'preparing', 'submitted', 'under_review', 'decision', 'enrolled',
]

function Pipeline({ summary }: { summary?: Summary }) {
  return (
    <section className="space-y-3">
      <SectionTitle
        title="Pipeline"
        aside={
          <Link to="/universities" className="text-accent">
            All programmes →
          </Link>
        }
      />
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
        {PIPELINE.map((status) => {
          const stage = summary?.pipeline.find((s) => s.status === status)
          return (
            <li key={status} className="space-y-1 bg-surface p-3">
              <p className="text-xs text-text-muted">{STAGES.find((s) => s.value === status)!.label}</p>
              <p className="font-serif text-xl tabular-nums">{stage?.count ?? 0}</p>
              <p className="text-xs text-text-muted">
                {stage?.next_deadline ? `Next: ${formatDay(stage.next_deadline)}` : '—'}
              </p>
            </li>
          )
        })}
      </ul>
      {summary && summary.offers_waiting > 0 && (
        <p className="text-xs text-text-muted">
          <Link to="/universities?stage=decision" className="font-medium text-accent">
            {summary.offers_waiting} {summary.offers_waiting === 1 ? 'offer is' : 'offers are'} waiting for your answer
          </Link>
        </p>
      )}
      {summary && !summary.pipeline.some((s) => s.count) && (
        <p className="text-xs text-text-muted">
          <Link to="/universities/new" className="font-medium text-accent">
            Add a programme
          </Link>{' '}
          to start tracking.
        </p>
      )}
    </section>
  )
}

/** What kind of thing an item is, in words. */
function need(item: { kind: Attention['kind']; rank: number }) {
  if (item.kind === 'setup') return 'Information'
  // Rank 2 is what the profile itself noticed: flagged figures and expired scores.
  return item.rank === 2 && item.kind !== 'upload' ? 'Check needed' : 'Action needed'
}

function Attentions({
  profile,
  resume,
  summary,
}: {
  profile: Profile
  resume?: string | null
  summary?: Summary
}) {
  // The server ranks what it knows (overdue, soon, to do); the profile's own items follow by kind.
  const own = attention(profile, resume).map((a) => ({ ...a, rank: a.kind === 'setup' ? 3 : 2 }))
  const all = [...(summary?.attention ?? []), ...own]
    .map((a, i) => ({ a, i }))
    .sort((x, y) => x.a.rank - y.a.rank || x.i - y.i)
    .map(({ a }) => a)
  const [showAll, setShowAll] = useState(false)
  const [first, ...rest] = all
  const items = showAll ? rest : rest.slice(0, 5)
  const FirstIcon = first && ICONS[first.kind]
  return (
    <section className="space-y-3">
      <SectionTitle title="Needs attention" aside={all.length} />
      {first ? (
        <div className="space-y-2 rounded-lg border border-border-strong bg-surface p-4">
          <p className="flex items-center gap-2 text-xs text-text-muted">
            <FirstIcon aria-hidden className="size-4 text-warning" />
            Next action · {need(first)}
          </p>
          <p className="font-serif text-base font-medium">{first.title}</p>
          <p className="text-xs text-text-muted">{first.detail}</p>
          <Link to={first.to} className={`${buttonClass('primary', 'sm')} mt-1`}>{first.action}</Link>
        </div>
      ) : (
        <p className="border-t border-border pt-3 text-compact text-text-muted">Nothing needs attention.</p>
      )}
      {!!items.length && (
        <ul className="divide-y divide-border border-y border-border">
          {items.map((item) => {
            const Icon = ICONS[item.kind]
            return (
              <li key={item.key} className="flex gap-3 py-3">
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs text-text-muted">{need(item)}</p>
                  <p className="text-compact font-medium">{item.title}</p>
                  <p className="text-xs text-text-muted">{item.detail}</p>
                  <Link to={item.to} className="inline-block pt-1 text-xs font-medium text-accent">
                    {item.action} →
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {rest.length > 5 && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="min-h-9 text-xs font-medium text-accent">
          {showAll ? 'Show fewer' : `Show all ${all.length}`}
        </button>
      )}
    </section>
  )
}

function Gaps({ summary }: { summary?: Summary }) {
  if (!summary?.gaps.length) return null
  return (
    <section className="space-y-3">
      <SectionTitle title="Missing for several programmes" aside={summary.gaps.length} />
      <ul className="divide-y divide-border border-y border-border">
        {summary.gaps.slice(0, 5).map((g) => (
          <li key={g.key} className="space-y-0.5 py-3">
            <p className="text-compact font-medium">{g.label}</p>
            <p className="text-xs text-text-muted">Needed by {g.count} programmes: {g.programmes.slice(0, 3).join(', ')}{g.programmes.length > 3 ? ' and more' : ''}.</p>
            {g.to && <Link to={g.to} className="inline-block pt-1 text-xs font-medium text-accent">{g.to.startsWith('/universities') ? 'Open →' : 'Add it once →'}</Link>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Budget() {
  const { preferences } = useAccount()
  const currency = preferences.budget_currency ?? 'INR'
  const finance = useFinanceSummary(currency, 'sem1')
  const data = finance.data
  const budget = data?.budget ? Number(data.budget) : null
  const committed = data ? Number(data.committed) : 0
  const uncosted = data?.unknown.length ?? 0

  return (
    <section className="space-y-3">
      <SectionTitle
        title="Committed costs"
        aside={
          <Link to="/finance" className="text-accent">
            Finance →
          </Link>
        }
      />
      {budget ? (
        <>
          <p className="font-serif text-2xl tabular-nums">
            {formatMoney(committed, currency, true)}{' '}
            <span className="text-base text-text-muted">of {formatMoney(budget, currency, true)}</span>
          </p>
          <Progress value={(committed / budget) * 100} />
          <p className={`text-xs ${committed > budget ? 'text-danger' : 'text-text-muted'}`}>
            {committed > budget
              ? 'Committed costs are over budget for the first semester.'
              : 'First semester: paid, due and planned expenses. Estimates are under Finance.'}
            {uncosted > 0 && ` ${uncosted} ${uncosted === 1 ? 'cost has' : 'costs have'} no amount yet.`}
          </p>
        </>
      ) : (
        <p className="text-compact text-text-muted">
          No budget set.{' '}
          <Link to="/profile/preferences" className="font-medium text-accent">
            Set one
          </Link>
        </p>
      )}
    </section>
  )
}

function Content({ profile }: { profile: Profile }) {
  const me = useAccount()
  const summary = useSummary().data
  const { preferences } = me
  const intake = preferences.intake?.[preferences.country]
  const sections = profile.sections.length
  const done = profile.sections.filter((s) => s.status === 'complete').length
  const missing = profile.uploads.filter((u) => !u.uploaded).length
  const resume = resumeStep(preferences.onboarding_step)
  // A new account, never set up: start the wizard.
  if (preferences.onboarding_step == null && profile.sections.every((s) => s.status === 'empty')) {
    return <Navigate to="/onboarding/personal" replace />
  }
  const step = resume ?? profile.sections.find((s) => s.status !== 'complete')?.key

  const open = summary?.applications_open ?? 0
  const ready = summary?.applications_ready ?? 0
  const title = open
    ? `${ready} of ${open} ${open === 1 ? 'application is' : 'applications are'} ready to submit`
    : `Your profile is ${percent(done, sections)}% complete`
  const notes = [
    open ? `Profile ${percent(done, sections)}% complete.` : '',
    missing ? `${missing} ${missing === 1 ? 'document is' : 'documents are'} still missing.` : 'Every profile document is uploaded.',
    intake ? `${termName(intake.term)} ${intake.year} intake.` : 'No intake chosen yet.',
  ]

  return (
    <div className="dashboard space-y-8">
      <PageHead
        eyebrow={dateLine(countryName(preferences.country))}
        title={title}
        note={notes.filter(Boolean).join(' ')}
      >
        <Link to="/calendar" className={headButton('outline')}>
          Open calendar
        </Link>
        {step && (
          <Link to={`/onboarding/${step}`} className={headButton('primary')}>
            {resume ? 'Resume setup' : 'Continue profile'}
          </Link>
        )}
      </PageHead>

      {open > 0 && (
        // Application readiness, drawn thin over the heading's divider. The heading gives the figures.
        <div className="-mt-[calc(2rem+1px)] [&>div]:h-0.5">
          <Progress value={percent(ready, open)} />
        </div>
      )}

      {/* On a phone, what needs attention comes first; on a desktop it heads the right column. */}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:grid-rows-[auto_1fr] lg:gap-x-24">
        <div className="min-w-0 lg:col-start-2 lg:row-start-1">
          <Attentions profile={profile} resume={resume} summary={summary} />
        </div>
        <div className="min-w-0 space-y-8 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <ComingUp summary={summary} />
          <Pipeline summary={summary} />
        </div>
        <div className="min-w-0 space-y-8 lg:col-start-2 lg:row-start-2">
          <Gaps summary={summary} />
          <Budget />
        </div>
      </div>

      <Link to="/profile/uploads" className={`${buttonClass('secondary')} w-full lg:hidden`}>
        Scan a document
      </Link>
    </div>
  )
}

export function Dashboard() {
  const profile = useProfile()
  const { preferences } = useAccount()
  // Everything the page shows is waited for, so that it fades in once and does not jump as
  // figures arrive. Only the first time: a later reload, such as a country switch, stays on screen.
  const summary = useSummary()
  const finance = useFinanceSummary(preferences.budget_currency ?? 'INR', 'sem1')
  const shown = useRef(false)
  shown.current ||= Boolean(profile.data) && !summary.isLoading && !finance.isLoading
  if (profile.data && shown.current) return <Content profile={profile.data} />
  return profile.error ? <ErrorState error={profile.error} onRetry={() => void profile.refetch()} /> : <Loading />
}
