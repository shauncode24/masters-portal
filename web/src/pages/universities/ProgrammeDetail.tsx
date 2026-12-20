import { Ellipsis, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { headButton } from '../../components/layout'
import { StatusPill, UniLogo } from '../../components/planner'
import { ErrorState, Loading, Notice } from '../../components/ui'
import { api, ApiError, call } from '../../lib/api'
import { countryName, termName } from '../../lib/countries'
import { useCreditSummaries } from '../../lib/credits'
import { useUpdateMe } from '../../lib/me'
import { useActiveInView } from '../../lib/useActiveInView'
import {
  confirmingSubmit, daysWords, formatDay, formatMoney, SETTLED, STAGES, useAction, useProgramme, useProgrammeChange,
  type ProgrammeDetail as Programme,
} from '../../lib/planner'
import { AcceptSheet, MoveSheet } from './detail/Readiness'
import { OUTCOMES } from './detail/CreditStatus'
import { AdmissionTab } from './detail/Admission'
import { ApplyTab } from './detail/Apply'
import { CreditMatchTab } from './detail/CreditMatch'
import { FitTab } from './detail/Fit'
import { MoneyTab } from './detail/Money'
import { openItems, OverviewTab, requirementsEntered } from './detail/Overview'
import { DecisionTab, ProgressTab } from './detail/Progress'
import { isTab, TABS, type TabKey } from './tabs'

/** The stage: one choice moves the programme there. */
function StageSelect({ p }: { p: Programme }) {
  const change = useProgrammeChange((status: Programme['status']) =>
    confirmingSubmit((confirm_submit) =>
      call(api.PATCH('/api/applications/{application_id}', { params: { path: { application_id: p.application_id } }, body: { status, confirm_submit } })),
    ),
  )
  return (
    <div className="flex flex-col items-end gap-1">
      <select
        aria-label="Stage"
        value={p.status}
        disabled={change.isPending}
        onChange={(event) => change.mutate(event.target.value as Programme['status'])}
        className="min-h-11 cursor-pointer rounded-lg border border-border-strong bg-surface px-3 text-sm font-medium text-text outline-none focus-visible:outline-none lg:min-h-9"
      >
        {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
      {change.error && <Notice tone="danger">{change.error.message}</Notice>}
    </div>
  )
}

/** One boxed figure. With somewhere to go, the whole box is a button. */
function Tile({ title, value, note, tone = '', noteTone = 'text-text-muted', open }: {
  title: string; value: React.ReactNode; note?: React.ReactNode; tone?: string; noteTone?: string; open?: () => void
}) {
  const body = (
    <>
      <span className="block text-compact text-text-muted">{title}</span>
      <span className={`mt-1 block font-serif text-xl leading-tight tabular-nums ${tone}`}>{value}</span>
      <span className={`mt-1 block text-xs ${noteTone}`}>{note || '\u00a0'}</span>
    </>
  )
  const box = 'block min-w-0 rounded-xl border border-border bg-surface p-4 text-left'
  return open ? (
    <button type="button" onClick={open} className={`${box} cursor-pointer hover:border-accent`}>{body}</button>
  ) : (
    <div className={box}>{body}</div>
  )
}

function Summary({ p, go }: { p: Programme; go: (tab: TabKey, sub?: string) => void }) {
  const c = p.cost
  const e = p.eligibility
  const de = p.university.country === 'de'
  const credits = useCreditSummaries(de)
  const credit = credits.data?.find((x) => x.programme_id === p.id)
  const drafted = p.documents.filter((d) => d.status === 'drafted').length
  const asked = p.recommenders.filter((r) => r.status === 'requested').length
  const priced = c && Number(c.total) > 0
  const settled = SETTLED.includes(p.status)
  return (
    <div className={`grid grid-cols-2 gap-3 md:grid-cols-3 ${de ? 'xl:grid-cols-6' : 'xl:grid-cols-5'}`}>
      <Tile
        title="Deadline"
        value={p.deadline ? formatDay(p.deadline) : <span className="text-warning">Not added</span>}
        note={p.deadline && p.days_left !== null && !settled ? daysWords(p.days_left) : ''}
        noteTone={p.days_left !== null && p.days_left <= 35 && !settled ? 'text-danger' : 'text-text-muted'}
      />
      <Tile
        title="Requirements"
        open={() => go('admission')}
        value={!requirementsEntered(p) ? <span className="text-warning">Not entered</span> : e.total ? `${e.met} of ${e.total} met` : 'None yet'}
        note={!requirementsEntered(p) ? (e.total ? `${e.met} of ${e.total} documents in your profile` : '') : [e.verify && `${e.verify} to verify`, e.not_met && `${e.not_met} not met`, e.unspecified && `${e.unspecified} not specified`].filter(Boolean).join(' · ')}
      />
      {de && (
        <Tile
          title="Credits"
          open={() => go('credits')}
          value={credit ? OUTCOMES[credit.outcome][0] : credits.data ? 'No rules yet' : '—'}
          note={credit ? `${credit.areas_met} of ${credit.areas_total} areas met${Number(credit.total_missing) > 0 ? ` · ${Number(credit.total_missing)} ECTS short` : ''}` : 'Add what it requires'}
        />
      )}
      <Tile
        title="Documents"
        open={() => go('apply')}
        value={p.documents_total ? `${p.documents_done} of ${p.documents_total} final` : 'None added'}
        note={p.documents_total ? `${drafted} drafted` : ''}
      />
      <Tile
        title="Recommendation letters"
        open={() => go('apply', 'letters')}
        value={p.recommenders_total ? `${p.recommenders_done} of ${p.recommenders_total} submitted` : 'None added'}
        note={p.recommenders_total ? `${asked} requested` : ''}
      />
      <Tile
        title={Number(c?.funding) > 0 ? 'Cost after funding' : 'Estimated cost'}
        open={() => go('money')}
        tone={priced ? 'text-accent' : ''}
        value={priced ? formatMoney(c.net, c.currency) : <span className="text-warning">Not added</span>}
        note={priced ? (c.within_budget === false ? 'Over budget' : c.missing.length ? 'Incomplete' : c.within_budget ? 'Within budget' : 'No budget set') : ''}
        noteTone={c?.within_budget === false ? 'text-danger' : c?.missing.length ? 'text-warning' : 'text-text-muted'}
      />
    </div>
  )
}

/** Shown once after the form saves: saved is not the same as ready to apply. */
function Saved({ p, show }: { p: Programme; show: () => void }) {
  const open = p.next_actions.length ? p.next_actions : p.fit.need
  return (
    <div role="status" className="space-y-1 rounded-lg border border-border bg-surface-muted p-3 text-compact">
      {p.ready ? (
        <p className="font-medium">Saved. This application is ready to submit.</p>
      ) : open.length ? (
        <>
          <p className="font-medium">Saved. It is not ready to apply yet. Still open:</p>
          <ul className="list-disc pl-5 text-text-muted">
            {open.slice(0, 3).map((item) => <li key={item.label}>{item.label}</li>)}
          </ul>
        </>
      ) : (
        <p className="font-medium">Saved.</p>
      )}
      <button type="button" onClick={show} className="min-h-11 font-medium text-accent lg:min-h-9">
        Check readiness
      </button>
    </div>
  )
}

function Content({ p }: { p: Programme }) {
  const justSaved = (useLocation().state as { saved?: boolean } | null)?.saved
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const tabs = TABS.filter((t) => t.key !== 'credits' || p.university.country === 'de')
  const tab: TabKey = isTab(params.get('tab')) && tabs.some((t) => t.key === params.get('tab')) ? (params.get('tab') as TabKey) : 'overview'
  const strip = useActiveInView<HTMLDivElement>(tab)
  const go = (next: TabKey, sub?: string) => {
    const query: Record<string, string> = next === 'overview' ? {} : { tab: next }
    if (sub) query.sub = sub
    setParams(query, { replace: true })
    window.scrollTo({ top: 0 })
  }
  const accept = useProgrammeChange(() =>
    call(api.POST('/api/programmes/{programme_id}/accept', { params: { path: { programme_id: p.id } } })),
  )
  const [sheet, setSheet] = useState<'move' | 'accept' | null>(null)
  const answered = p.offers.some((o) => o.response !== 'pending')
  const remove = useAction(() => call(api.DELETE('/api/programmes/{programme_id}', { params: { path: { programme_id: p.id } } })))

  // Some names already start with the degree ("MSc Computer Science").
  const course = p.degree && !p.name.toLowerCase().startsWith(p.degree.toLowerCase()) ? `${p.degree} ${p.name}` : p.name
  const eyebrow = [
    course,
    countryName(p.university.country),
    p.intake_term && p.intake_year ? `Starts ${termName(p.intake_term)} ${p.intake_year}` : null,
  ].filter(Boolean).join(' · ')
  const openCount = openItems(p).length
  // Once the application has gone, there is nothing to be ready for.
  const status = SETTLED.includes(p.status)
    ? null
    : p.ready
      ? 'Ready to submit.'
      : `Not ready to submit yet.${openCount ? ` ${openCount} ${openCount === 1 ? 'thing is' : 'things are'} still open.` : ''}`
  const badge: Partial<Record<TabKey, string>> = {
    admission: requirementsEntered(p) && p.eligibility.total ? `${p.eligibility.met}/${p.eligibility.total}` : '',
    progress: p.tasks.length ? String(p.tasks.length) : '',
  }

  const showReadiness = () => {
    setParams({}, { replace: true, state: { saved: true } })
    requestAnimationFrame(() => document.getElementById('readiness')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  return (
    <div className="programme-page space-y-6">
      <header className="space-y-4">
        <Link to="/universities" className="inline-block text-compact text-text-muted hover:text-text">← All universities</Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <UniLogo name={p.university.name} url={p.university.logo_url} size="lg" />
            <div className="min-w-0 space-y-1">
              <p className="text-compact text-text-muted">{eyebrow}</p>
              <h1 className="flex flex-wrap items-center gap-3 font-serif text-2xl font-medium tracking-tight">
                {p.university.name}
                {p.outcome && <StatusPill status={p.status} outcome={p.outcome} />}
              </h1>
              {status && <p className="text-compact text-text-muted">{status}</p>}
              {(p.official_url || p.university.website) && (
                <p className="flex flex-wrap gap-x-4 text-compact">
                  {p.official_url && <a href={p.official_url} target="_blank" rel="noreferrer" className="text-accent">Official programme page ↗</a>}
                  {p.university.website && <a href={p.university.website} target="_blank" rel="noreferrer" className="text-accent">University website ↗</a>}
                </p>
              )}
              {p.field_match === false && <p className="text-compact text-warning">Your field of study is not in this programme’s name.</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StageSelect p={p} />
            {!p.accepted && (
              <button type="button" onClick={() => accept.mutate(undefined)} className={headButton('outline')}>Accept from research</button>
            )}
            <Link to={`/universities/${p.id}/edit`} className={headButton('outline')}>Edit programme</Link>
            <Link to={`/copilot?programme=${p.id}`} className={headButton('primary')}>Ask the assistant</Link>
            <details
              className="relative"
              onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute('open')}
            >
              <summary className={`${headButton('outline')} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
                <Ellipsis aria-hidden className="size-4" /> More
              </summary>
              <div className="absolute right-0 z-20 mt-2 w-60 rounded-lg border border-border bg-surface p-2 shadow-card">
                <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-compact hover:bg-surface-muted" onClick={() => setSheet('move')}>
                  Move to {p.university.country === 'de' ? 'the US' : 'Germany'}
                </button>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-compact text-danger hover:bg-surface-muted"
                  onClick={() =>
                    window.confirm(`Remove ${p.name} and everything tracked for it? It stays in the bin under Settings for 30 days.`) &&
                    remove.mutate(undefined, { onSuccess: () => void navigate('/universities') })
                  }
                >
                  <Trash2 aria-hidden className="size-4" /> Remove programme
                </button>
              </div>
            </details>
          </div>
        </div>
      </header>
      {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
      {justSaved && <Saved p={p} show={showReadiness} />}
      {answered && (
        <p className="rounded-lg bg-surface-muted p-3 text-compact">
          You answered an offer.{' '}
          <button type="button" onClick={() => setSheet('accept')} className="font-medium text-accent underline">See what usually follows</button>
        </p>
      )}
      {sheet === 'move' && <MoveSheet p={p} onClose={() => setSheet(null)} />}
      {sheet === 'accept' && <AcceptSheet p={p} onClose={() => setSheet(null)} />}

      <Summary p={p} go={go} />

      <div ref={strip} role="tablist" aria-label="Programme sections" className="relative -mx-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden px-4 lg:mx-0 lg:px-0">
        {tabs.map((t) => (
          <button
            key={t.key}
            id={`tab-${t.key}`}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            aria-controls="tab-panel"
            onClick={() => go(t.key)}
            className={`-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-3 text-sm ${
              tab === t.key ? 'border-text font-semibold text-text' : 'border-transparent text-text-muted hover:text-text'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {t.label}
              {badge[t.key] && <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-xs font-normal tabular-nums text-text-muted">{badge[t.key]}</span>}
            </span>
          </button>
        ))}
      </div>

      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && <OverviewTab p={p} go={go} />}
        {tab === 'admission' && <AdmissionTab p={p} />}
        {tab === 'credits' && <CreditMatchTab p={p} />}
        {tab === 'apply' && <ApplyTab p={p} />}
        {tab === 'money' && <MoneyTab p={p} />}
        {tab === 'fit' && <FitTab p={p} />}
        {tab === 'progress' && <ProgressTab p={p} />}
        {tab === 'decision' && <DecisionTab p={p} />}
      </div>
    </div>
  )
}

/** A programme that belongs to the country the toggle is not on: not shown, but one tap away. */
function OtherCountry({ country }: { country?: 'us' | 'de' }) {
  const update = useUpdateMe()
  const name = country ? countryName(country) : 'the other country'
  return (
    <div className="mx-auto max-w-md space-y-3 py-16 text-center">
      <h1 className="font-serif text-lg font-medium">This programme is in {name}</h1>
      <p className="text-compact text-text-muted">You are looking at the other country, so it is hidden. Nothing was lost.</p>
      <div className="flex justify-center gap-2">
        {country && <button type="button" className={headButton('primary')} onClick={() => update.mutate({ country })}>Switch to {name}</button>}
        <Link to="/universities" className={headButton('outline')}>Back to the list</Link>
      </div>
    </div>
  )
}

export function ProgrammeDetail() {
  const { id = '' } = useParams()
  const query = useProgramme(id)
  if (query.error instanceof ApiError && query.error.code === 'wrong_country') {
    return <OtherCountry country={query.error.country} />
  }
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  return <Content p={query.data} />
}