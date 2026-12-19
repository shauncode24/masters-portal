import { Clock, FileUp, TriangleAlert, Wand2, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate } from 'react-router'
import { headButton, PageHead, Pill, Progress } from '../components/layout'
import { buttonClass, ErrorState, Loading } from '../components/ui'
import { attention, type Attention } from '../lib/attention'
import { countryName, termName } from '../lib/countries'
import { formatMoney, useSummary as useFinanceSummary } from '../lib/finance'
import { resumeStep, useAccount } from '../lib/me'
import { formatDay, parseDay, STAGES, useActivity, useSummary, type Summary } from '../lib/planner'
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

function ComingUp({ summary }: { summary?: Summary }) {
  // One list from the server: deadlines, tasks, tests, letters, passport, intake and visa dates.
  const planned = (summary?.upcoming ?? [])
    .map((item) => ({
      key: item.key,
      date: parseDay(item.date),
      title: item.title,
      meta: [...new Set([KIND_META[item.kind], item.subtitle].filter(Boolean))].join(' · '),
    }))
  const items = planned.sort((a, b) => a.date.getTime() - b.date.getTime())
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const soon = new Date(today)
  soon.setDate(soon.getDate() + 14)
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
                      <span className="block text-[11px] text-text-muted">
                        {new Intl.DateTimeFormat('en-GB', { weekday: 'short' }).format(item.date)}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-medium">{item.title}</span>
                      <span className="block text-xs text-text-muted">{item.meta}</span>
                    </span>
                    {item.date < today ? (
                      <Pill tone="danger">Overdue</Pill>
                    ) : (
                      item.date <= soon && <Pill tone="warning">Soon</Pill>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="border-t border-border pt-3 text-[13px] text-text-muted">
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
  const items = showAll ? all : all.slice(0, 6)
  return (
    <section className="space-y-3">
      <SectionTitle title="Needs attention" aside={all.length} />
      {items.length ? (
        <ul className="divide-y divide-border border-y border-border">
          {items.map((item) => {
            const Icon = ICONS[item.kind]
            return (
              <li key={item.key} className="flex gap-3 py-3">
                <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[13px] font-medium">{item.title}</p>
                  <p className="text-xs text-text-muted">{item.detail}</p>
                  <Link to={item.to} className="inline-block pt-1 text-xs font-medium text-accent">
                    {item.action} →
                  </Link>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="border-t border-border pt-3 text-[13px] text-text-muted">Nothing needs attention.</p>
      )}
      {all.length > 6 && (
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
            <p className="text-[13px] font-medium">{g.label}</p>
            <p className="text-xs text-text-muted">Needed by {g.count} programmes: {g.programmes.slice(0, 3).join(', ')}{g.programmes.length > 3 ? ' and more' : ''}.</p>
            {g.to && <Link to={g.to} className="inline-block pt-1 text-xs font-medium text-accent">{g.to.startsWith('/universities') ? 'Open →' : 'Add it once →'}</Link>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function Changes() {
  const feed = useActivity().data
  if (!feed?.length) return null
  return (
    <section className="space-y-3">
      <SectionTitle title="What changed" aside="Automatic changes can be undone where they appear" />
      <ul className="divide-y divide-border border-y border-border">
        {feed.slice(0, 8).map((a) => (
          <li key={a.id} className="flex items-start justify-between gap-3 py-2.5">
            <span className="text-[13px]">
              {a.automatic && <Pill tone="neutral">Automatic</Pill>} {a.message}
            </span>
            {a.programme_id && <Link to={`/universities/${a.programme_id}`} className="shrink-0 text-xs font-medium text-accent">Open</Link>}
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
            <span className="text-[15px] text-text-muted">of {formatMoney(budget, currency, true)}</span>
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
        <p className="text-[13px] text-text-muted">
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
    <div className="space-y-8">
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

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-24">
        <div className="min-w-0 space-y-8">
          <ComingUp summary={summary} />
          <Pipeline summary={summary} />
          <Changes />
        </div>
        <div className="min-w-0 space-y-8">
          <Attentions profile={profile} resume={resume} summary={summary} />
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
  return profile.data ? (
    <Content profile={profile.data} />
  ) : profile.error ? (
    <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
  ) : (
    <Loading />
  )
}
