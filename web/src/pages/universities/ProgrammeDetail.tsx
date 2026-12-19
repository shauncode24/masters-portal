import { Ellipsis, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { headButton, PageHead } from '../../components/layout'
import { DaysLeft, StatusPill, UniLogo } from '../../components/planner'
import { ErrorState, Loading, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import { ApiError } from '../../lib/api'
import { countryName, termLabel } from '../../lib/countries'
import { useCreditSummaries } from '../../lib/credits'
import { useUpdateMe } from '../../lib/me'
import { useActiveInView } from '../../lib/useActiveInView'
import {
  confirmingSubmit, formatDay, formatMoney, SETTLED, STAGES, useAction, useProgramme, useProgrammeChange,
  type ProgrammeDetail as Programme,
} from '../../lib/planner'
import { AcceptSheet, MoveSheet } from './detail/Readiness'
import { OUTCOMES } from './detail/CreditStatus'
import { AdmissionTab } from './detail/Admission'
import { ApplyTab } from './detail/Apply'
import { CreditMatchTab } from './detail/CreditMatch'
import { FitTab } from './detail/Fit'
import { MoneyTab } from './detail/Money'
import { OverviewTab } from './detail/Overview'
import { ProgressTab } from './detail/Progress'
import { Collapsible } from './detail/shared'
import { isTab, TABS, type TabKey } from './tabs'

/** The stage, at the top: always visible, one choice moves the programme there. */
function StageSelect({ p }: { p: Programme }) {
  const change = useProgrammeChange((status: Programme['status']) =>
    confirmingSubmit((confirm_submit) =>
      call(api.PATCH('/api/applications/{application_id}', { params: { path: { application_id: p.application_id } }, body: { status, confirm_submit } })),
    ),
  )
  return (
    <div className="flex flex-col items-end gap-1">
      <label className="inline-flex items-center gap-2 text-[13px] font-medium text-text-muted">
        Stage
        <select
          aria-label="Stage"
          value={p.status}
          disabled={change.isPending}
          onChange={(event) => change.mutate(event.target.value as Programme['status'])}
          className="min-h-10 cursor-pointer rounded-lg border border-border-strong bg-surface px-3 text-sm font-semibold text-text outline-none focus:outline-none focus-visible:outline-none"
        >
          {STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </label>
      {change.error && <Notice tone="danger">{change.error.message}</Notice>}
    </div>
  )
}

/** Label, main value, supporting line, bar. A card with somewhere to go is one large link. */
function Tile({ title, value, note, noteTone = 'text-text-muted', bar, open }: {
  title: string; value: React.ReactNode; note?: React.ReactNode; noteTone?: string
  bar?: { share: number; tone: string }[]; open?: () => void
}) {
  const body = (
    <>
      <span className="flex justify-between gap-2 text-xs text-text-muted">
        {title}
        {open && <span aria-hidden className="text-accent">View</span>}
      </span>
      <span className="block text-sm font-medium tabular-nums">{value}</span>
      <span className={`block text-xs ${noteTone}`}>{note}</span>
      {bar && (
        <span aria-hidden className="mt-auto flex h-1.5 overflow-hidden rounded-full bg-border">
          {bar.map((b, i) => <span key={i} className={b.tone} style={{ width: `${b.share * 100}%` }} />)}
        </span>
      )}
    </>
  )
  const box = 'flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-surface p-3 text-left'
  return open ? (
    <button type="button" onClick={open} className={`${box} cursor-pointer hover:border-accent`}>{body}</button>
  ) : (
    <div className={box}>{body}</div>
  )
}

const BAR_TONE = { success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', neutral: 'bg-border-strong' }

function Summary({ p, go }: { p: Programme; go: (tab: TabKey) => void }) {
  const c = p.cost
  const e = p.eligibility
  const de = p.university.country === 'de'
  const credits = useCreditSummaries(de)
  const credit = credits.data?.find((x) => x.programme_id === p.id)
  const count = (done: number, total: number) => (total ? `${done} of ${total}` : 'None added')
  const meter = (done: number, total: number) => [{ share: total ? done / total : 0, tone: done === total ? 'bg-success' : 'bg-accent' }]
  const share = (n: number) => (e.total ? n / e.total : 0)
  const priced = c && Number(c.total) > 0
  return (
    <div className={`grid grid-cols-2 gap-3 ${de ? 'lg:grid-cols-3 xl:grid-cols-6' : 'lg:grid-cols-5'}`}>
      <Tile
        title="Deadline"
        value={p.deadline ? formatDay(p.deadline) : <span className="text-warning">Not added</span>}
        note={p.deadline && <DaysLeft days={p.days_left} settled={SETTLED.includes(p.status)} />}
      />
      <Tile
        title="Listed requirements"
        open={() => go('admission')}
        value={e.total ? `${e.met} of ${e.total} met` : 'None yet'}
        note={[e.verify && `${e.verify} to verify`, e.not_met && `${e.not_met} not met`, e.unspecified && `${e.unspecified} not specified`].filter(Boolean).join(' · ')}
        bar={[{ share: share(e.met), tone: 'bg-success' }, { share: share(e.verify), tone: 'bg-warning' }, { share: share(e.not_met), tone: 'bg-danger' }]}
      />
      {de && (
        <Tile
          title="Credits"
          open={() => go('credits')}
          value={credit ? OUTCOMES[credit.outcome][0] : credits.data ? 'No rules yet' : '—'}
          note={credit ? `${credit.areas_met} of ${credit.areas_total} areas${Number(credit.total_missing) > 0 ? ` · ${Number(credit.total_missing)} ECTS short` : ''}` : 'Add what it requires'}
          bar={[{ share: credit?.areas_total ? credit.areas_met / credit.areas_total : 0, tone: BAR_TONE[credit ? OUTCOMES[credit.outcome][1] : 'neutral'] }]}
        />
      )}
      <Tile title="Documents" open={() => go('apply')} value={count(p.documents_done, p.documents_total)} note={p.documents_total ? 'Final' : ''} bar={meter(p.documents_done, p.documents_total)} />
      <Tile title="Letters" open={() => go('apply')} value={count(p.recommenders_done, p.recommenders_total)} note={p.recommenders_total ? 'Submitted' : ''} bar={meter(p.recommenders_done, p.recommenders_total)} />
      <Tile
        title="Estimated cost"
        open={() => go('money')}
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
    <div role="status" className="space-y-1 rounded-lg border border-border bg-surface-muted p-3 text-[13px]">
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
  const go = (next: TabKey) => {
    setParams(next === 'overview' ? {} : { tab: next }, { replace: true })
    window.scrollTo({ top: 0 })
  }
  const accept = useProgrammeChange(() =>
    call(api.POST('/api/programmes/{programme_id}/accept', { params: { path: { programme_id: p.id } } })),
  )
  const [sheet, setSheet] = useState<'move' | 'accept' | null>(null)
  const answered = p.offers.some((o) => o.response !== 'pending')
  const remove = useAction(() => call(api.DELETE('/api/programmes/{programme_id}', { params: { path: { programme_id: p.id } } })))
  const place = [p.university.name, p.university.city, p.university.ranking ? `Ranked #${p.university.ranking}` : null, p.intake_term && p.intake_year ? `${termLabel(p.intake_term, p.university.country)} ${p.intake_year}` : null]

  const badge: Partial<Record<TabKey, string>> = {
    admission: p.eligibility.total ? `${p.eligibility.met}/${p.eligibility.total}` : '',
    apply: p.documents_total ? `${p.documents_done}/${p.documents_total}` : '',
    money: p.funding.length ? String(p.funding.length) : '',
    fit: p.fit_items.length ? String(p.fit_items.length) : '',
    progress: p.tasks.filter((t) => !t.done).length ? String(p.tasks.filter((t) => !t.done).length) : '',
  }

  const showReadiness = () => {
    setParams({}, { replace: true, state: { saved: true } })
    requestAnimationFrame(() => document.getElementById('readiness')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  return (
    <div className="space-y-6">
      <PageHead
        eyebrow={<Link to="/universities" className="text-accent">← Universities</Link>}
        title={
          <span className="flex items-center gap-3">
            <UniLogo name={p.university.name} url={p.university.logo_url} size="lg" />
            <span className="min-w-0">
              {p.name}
              <span className="mt-1 flex flex-wrap items-center gap-2 font-sans text-sm font-normal tracking-normal">
                {/* The stage is in the box beside; the pill only adds how it ended. */}
                {p.outcome && <StatusPill status={p.status} outcome={p.outcome} />}
                {p.degree && <span className="text-text-muted">{p.degree}</span>}
              </span>
            </span>
          </span>
        }
        note={place.filter(Boolean).join(' · ')}
      >
        <StageSelect p={p} />
        {!p.accepted && (
          <button type="button" onClick={() => accept.mutate(undefined)} className={headButton('primary')}>Accept from research</button>
        )}
        <Link to={`/copilot?programme=${p.id}`} className={headButton('outline')}>Ask about this</Link>
        <Link to={`/universities/${p.id}/edit`} className={headButton('outline')}>Edit</Link>
        {/* The rare actions. Closes when the focus moves elsewhere. */}
        <details
          className="relative"
          onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && event.currentTarget.removeAttribute('open')}
        >
          <summary className={`${headButton('ghost')} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
            <Ellipsis aria-hidden className="size-4" /> More
          </summary>
          <div className="absolute right-0 z-20 mt-2 w-60 rounded-xl border border-border bg-surface p-2 shadow-card">
            <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-md px-2.5 text-left text-[13px] hover:bg-surface-muted" onClick={() => setSheet('move')}>
              Move to {p.university.country === 'de' ? 'the US' : 'Germany'}
            </button>
            <button
              type="button"
              className="flex min-h-11 w-full items-center gap-2 rounded-md px-2.5 text-left text-[13px] text-danger hover:bg-surface-muted"
              onClick={() =>
                window.confirm(`Remove ${p.name} and everything tracked for it? It stays in the bin under Settings for 30 days.`) &&
                remove.mutate(undefined, { onSuccess: () => void navigate('/universities') })
              }
            >
              <Trash2 aria-hidden className="size-4" /> Remove programme
            </button>
          </div>
        </details>
      </PageHead>
      {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
      {justSaved && <Saved p={p} show={showReadiness} />}
      {answered && (
        <p className="rounded-lg bg-surface-muted p-3 text-[13px]">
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
            <span className="inline-flex items-baseline gap-1.5">
              {t.label}
              {badge[t.key] && <span className="text-xs tabular-nums text-text-muted">{badge[t.key]}</span>}
            </span>
          </button>
        ))}
      </div>

      <Collapsible.Provider value={p.university.country === 'de'}>
      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && <OverviewTab p={p} go={go} />}
        {tab === 'admission' && <AdmissionTab p={p} />}
        {tab === 'credits' && <CreditMatchTab p={p} />}
        {tab === 'apply' && <ApplyTab p={p} />}
        {tab === 'money' && <MoneyTab p={p} />}
        {tab === 'fit' && <FitTab p={p} />}
        {tab === 'progress' && <ProgressTab p={p} />}
      </div>
      </Collapsible.Provider>
    </div>
  )
}

/** A programme that belongs to the country the toggle is not on: not shown, but one tap away. */
function OtherCountry({ country }: { country?: 'us' | 'de' }) {
  const update = useUpdateMe()
  const name = country ? countryName(country) : 'the other country'
  return (
    <div className="mx-auto max-w-md space-y-3 py-16 text-center">
      <h1 className="font-serif text-xl font-medium">This programme is in {name}</h1>
      <p className="text-[13px] text-text-muted">You are looking at the other country, so it is hidden. Nothing was lost.</p>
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
