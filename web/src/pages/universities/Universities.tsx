import { Columns2, GraduationCap, Plus, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { headButton, PageHead } from '../../components/layout'
import { Segmented } from '../../components/rows'
import { DaysLeft, EligibilityBar, StatusPill, UniLogo } from '../../components/planner'
import { Button, controlClass, EmptyState, ErrorState, Loading } from '../../components/ui'
import { api, call } from '../../lib/api'
import { countryName, termLabel } from '../../lib/countries'
import { useRates } from '../../lib/finance'
import { useCreditSummaries, type Summary } from '../../lib/credits'
import { useAccount } from '../../lib/me'
import { useWide } from '../../lib/useWide'
import {
  daysWords, formatDay, formatMoney, periodLabel, SETTLED, STAGES, useAction, useProgrammes,
  type ProgrammeRow, type Status,
} from '../../lib/planner'
import { CreditStatus } from './detail/CreditStatus'
import { QuickAdd } from './QuickAdd'
import { Timeline } from './Timeline'

const MAX_COMPARE = 4
// Shown even when empty; later stages appear once something is in them.
const CORE: Status[] = ['interested', 'shortlisted', 'researching', 'preparing', 'submitted']

type Sort = 'deadline' | 'ranking' | 'name' | 'tuition' | 'eligibility'
const SORTS: { value: Sort; label: string }[] = [
  { value: 'deadline', label: 'Nearest deadline' },
  { value: 'ranking', label: 'Best ranked' },
  { value: 'name', label: 'Name' },
  { value: 'tuition', label: 'Lowest tuition' },
  { value: 'eligibility', label: 'Most requirements met' },
]

function sorted(list: ProgrammeRow[], by: Sort, convert: Convert) {
  const rank = (p: ProgrammeRow) => (p.eligibility.total ? p.eligibility.met / p.eligibility.total : -1)
  const order: Record<Sort, (a: ProgrammeRow, b: ProgrammeRow) => number> = {
    deadline: (a, b) => (a.deadline ?? '9999').localeCompare(b.deadline ?? '9999') || a.name.localeCompare(b.name),
    ranking: (a, b) => (a.university.ranking ?? Infinity) - (b.university.ranking ?? Infinity) || a.university.name.localeCompare(b.university.name),
    name: (a, b) => a.university.name.localeCompare(b.university.name) || a.name.localeCompare(b.name),
    tuition: (a, b) => (yearly(a, convert) ?? Infinity) - (yearly(b, convert) ?? Infinity),
    eligibility: (a, b) => rank(b) - rank(a),
  }
  return [...list].sort(order[by])
}

interface Filters {
  intake: string
  discipline: string
  degree: string
  language: string
  route: string
  maxTuition: string
  q: string
  // Only programmes whose name or discipline matches the field of study in preferences.
  field: boolean
}
const NONE: Filters = { intake: '', discipline: '', degree: '', language: '', route: '', maxTuition: '', q: '', field: false }

const intakeKey = (p: ProgrammeRow) => (p.intake_term && p.intake_year ? `${p.intake_term}-${p.intake_year}` : '')
const intakeLabel = (key: string, country?: 'us' | 'de') => {
  const [term, year] = key.split('-')
  return `${termLabel(term as never, country ?? 'us')} ${year}`
}

type Convert = (amount: number, currency: string) => number | null

/** Tuition per year in the country's currency, so a limit and a sort compare like with like. */
function yearly(p: ProgrammeRow, convert: Convert) {
  if (p.tuition_amount === null) return null
  const n = convert(Number(p.tuition_amount), p.tuition_currency ?? '')
  if (n === null) return null
  if (p.tuition_period === 'semester') return n * 2
  if (p.tuition_period === 'total') return p.duration_months ? (n / p.duration_months) * 12 : n
  return n
}

function matches(p: ProgrammeRow, f: Filters, convert: Convert) {
  const q = f.q.trim().toLowerCase()
  const tuition = yearly(p, convert)
  return (
    (!f.field || p.field_match !== false) &&
    (!f.intake || intakeKey(p) === f.intake) &&
    (!f.discipline || p.discipline === f.discipline) &&
    (!f.degree || p.degree === f.degree) &&
    (!f.language || p.language === f.language) &&
    (!f.route || p.route === f.route) &&
    (!f.maxTuition || (tuition !== null && tuition <= Number(f.maxTuition))) &&
    (!q || [p.name, p.university.name, p.specialization, p.discipline].some((v) => v?.toLowerCase().includes(q)))
  )
}

const unique = (values: (string | null | undefined)[]) =>
  [...new Set(values.filter((v): v is string => !!v))].sort()

function FilterPanel({
  filters, set, programmes,
}: { filters: Filters; set: (patch: Partial<Filters>) => void; programmes: ProgrammeRow[] }) {
  const studyField = useAccount().preferences.study_field
  const select = (label: string, key: Exclude<keyof Filters, 'field'>, options: { value: string; label: string }[]) => (
    <label className="block space-y-1 text-xs text-text-muted">
      {label}
      <select
        value={filters[key]}
        onChange={(event) => set({ [key]: event.target.value })}
        className={`${controlClass} min-h-9 text-compact text-text`}
      >
        <option value="">Any</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  )
  const plain = (values: (string | null)[]) => unique(values).map((v) => ({ value: v, label: v }))
  return (
    <div className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
      {studyField && (
        <label className="flex items-center gap-2 text-xs text-text-muted sm:col-span-2 lg:col-span-4">
          <input type="checkbox" checked={filters.field} onChange={(e) => set({ field: e.target.checked })} className="size-4 accent-accent" />
          Only programmes that match my field of study ({studyField})
        </label>
      )}
      {select('Start', 'intake', unique(programmes.map(intakeKey)).map((v) => ({ value: v, label: intakeLabel(v, programmes[0]?.university.country) })))}
      {select('Discipline', 'discipline', plain(programmes.map((p) => p.discipline)))}
      {select('Degree', 'degree', plain(programmes.map((p) => p.degree)))}
      {select('Language', 'language', plain(programmes.map((p) => p.language)))}
      {select('Route', 'route', [{ value: 'direct', label: 'Direct' }, { value: 'uni_assist', label: 'uni-assist' }])}
      <label className="block space-y-1 text-xs text-text-muted">
        Tuition up to, per year ({useAccount().preferences.country === 'de' ? 'EUR' : 'USD'})
        <input
          type="number"
          min={0}
          inputMode="numeric"
          value={filters.maxTuition}
          onChange={(event) => set({ maxTuition: event.target.value })}
          className={`${controlClass} min-h-9 text-compact text-text`}
        />
      </label>
    </div>
  )
}

function Tuition({ p }: { p: ProgrammeRow }) {
  const money = formatMoney(p.tuition_amount, p.tuition_currency)
  if (!money) return <span className="text-compact text-warning">Not added</span>
  return Number(p.tuition_amount) === 0 ? (
    <span className="text-sm">No tuition</span>
  ) : (
    <span className="text-sm tabular-nums">{money} <span className="text-xs text-text-muted">{periodLabel(p.tuition_period)}</span></span>
  )
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-xs text-text-muted">{label}</p>
      {children}
    </div>
  )
}

function ApplicationBar({ p }: { p: ProgrammeRow }) {
  const { documents_done: done, documents_total: total, recommenders_total: letters } = p
  const parts = [total ? `${done}/${total} ready` : 'None added']
  if (letters) parts.push(`${p.recommenders_done}/${letters} letters`)
  return (
    <div className="min-w-0 space-y-2">
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-border">
        <span className={`block h-full ${done === total ? 'bg-success' : 'bg-accent'}`} style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      <p className="text-xs text-text-muted">{parts.join(' · ')}</p>
    </div>
  )
}

function Card({
  p, selected, toggle, canSelect, onAccept, credit,
}: {
  p: ProgrammeRow; selected: boolean; toggle: () => void; canSelect: boolean; onAccept?: () => void
  credit?: Summary | null
}) {
  const settled = SETTLED.includes(p.status)
  const title = `${p.name}, ${p.university.name}`
  const facts = [
    p.degree,
    p.duration_months ? `${p.duration_months} months` : null,
    p.language,
    p.credits ? `${p.credits} ${p.credit_unit === 'ects' ? 'ECTS' : 'credits'}` : null,
    p.intake_term && p.intake_year ? `Starts ${termLabel(p.intake_term, p.university.country)} ${p.intake_year}` : null,
  ].filter(Boolean)
  return (
    <li className={`relative rounded-2xl border bg-surface p-4 sm:p-5 ${selected ? 'border-accent' : 'border-border'}`}>
      <div className="flex items-start gap-3">
        <UniLogo name={p.university.name} url={p.university.logo_url} />
        <div className="min-w-0 flex-1">
          <Link
            to={`/universities/${p.id}`}
            aria-label={title}
            className="block font-serif text-lg font-medium leading-snug after:absolute after:inset-0 after:rounded-2xl hover:underline"
          >
            {p.university.name}
            {p.university.ranking && <span className="ml-2 font-sans text-compact text-text-muted tabular-nums">#{p.university.ranking}</span>}
          </Link>
          <p className="text-compact text-text-muted">
            <span className="text-text">{p.name}</span>
            {p.university.city && ` · ${p.university.city}`}
            {p.recheck && <span className="text-warning"> · recheck</span>}
          </p>
          {facts.length > 0 && <p className="mt-1 text-xs text-text-muted">{facts.join(' · ')}</p>}
          {(p.fit.need.length > 0 || p.warnings.length > 0) && (
            <p className="mt-1 text-xs text-warning">
              {p.fit.need.length > 0 && `You need ${p.fit.need.length} more ${p.fit.need.length === 1 ? 'thing' : 'things'}`}
              {p.fit.need.length > 0 && p.warnings.length > 0 && ' · '}
              {p.warnings[0]?.message}
            </p>
          )}
          {p.fit.need.length === 0 && p.fit.have.length > 0 && p.warnings.length === 0 && (
            <p className="mt-1 text-xs text-success">Everything asked for is in your profile.</p>
          )}
        </div>
        <div className="relative z-10 flex shrink-0 flex-col items-end gap-2">
          {onAccept ? (
            <Button variant="secondary" size="sm" onClick={onAccept}>Accept</Button>
          ) : (
            <StatusPill status={p.status} outcome={p.outcome} />
          )}
          <label className="inline-flex min-h-8 items-center gap-2 text-xs text-text-muted">
            <input
              type="checkbox"
              aria-label={`Compare ${title}`}
              checked={selected}
              disabled={!selected && !canSelect}
              onChange={toggle}
              className="size-4 accent-accent"
            />
            Compare
          </label>
        </div>
      </div>
      <div className={`mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3 ${p.university.country === 'de' ? 'sm:grid-cols-3 lg:grid-cols-5' : 'sm:grid-cols-4'}`}>
        <Stat label="Deadline">
          {p.deadline ? (
            <span className="block text-sm tabular-nums">
              {formatDay(p.deadline)}
              <DaysLeft days={p.days_left} settled={settled} />
            </span>
          ) : (
            <span className="text-compact text-warning">Not added</span>
          )}
        </Stat>
        <Stat label="Tuition"><Tuition p={p} /></Stat>
        <Stat label="Requirements"><EligibilityBar eligibility={p.eligibility} /></Stat>
        {p.university.country === 'de' && (
          <Stat label="Credit requirement">{credit !== undefined && <CreditStatus programmeId={p.id} credit={credit} />}</Stat>
        )}
        <Stat label="Application documents"><ApplicationBar p={p} /></Stat>
      </div>
    </li>
  )
}

/** One programme on one line: the university and its rank. */
function Row({
  p, programme, selected, toggle, canSelect, onAccept,
}: {
  p: ProgrammeRow; selected: boolean; toggle: () => void; canSelect: boolean; onAccept?: () => void
  /** Show the programme too, when its university is listed more than once. */
  programme: boolean
}) {
  const title = `${p.name}, ${p.university.name}`
  return (
    <li className="relative flex min-h-12 items-center gap-3 px-4 py-2 hover:bg-surface-muted">
      <span className="w-10 shrink-0 text-compact text-text-muted tabular-nums">
        {p.university.ranking && `#${p.university.ranking}`}
      </span>
      <Link
        to={`/universities/${p.id}`}
        aria-label={title}
        className="min-w-0 flex-1 truncate text-base font-medium after:absolute after:inset-0 hover:underline"
      >
        {p.university.name}
        {programme && <span className="ml-2 text-compact font-normal text-text-muted">{p.name}</span>}
      </Link>
      {onAccept && (
        <Button variant="secondary" size="sm" className="relative z-10" onClick={onAccept}>Accept</Button>
      )}
      <input
        type="checkbox"
        aria-label={`Compare ${title}`}
        title="Compare"
        checked={selected}
        disabled={!selected && !canSelect}
        onChange={toggle}
        className="relative z-10 size-4 shrink-0 accent-accent"
      />
    </li>
  )
}

type View = 'expanded' | 'list'
const VIEW_KEY = 'universities-view'

function Overview({ rows }: { rows: ProgrammeRow[] }) {
  const live = rows.filter((p) => p.status !== 'archived')
  const next = live
    .filter((p) => p.deadline && p.days_left !== null && p.days_left >= 0 && !SETTLED.includes(p.status))
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0]
  const applying = live.filter((p) => p.status === 'preparing').length
  const applied = live.filter((p) => ['submitted', 'under_review'].includes(p.status)).length
  const count = (o: string) => live.filter((p) => p.outcome === o).length
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        <dt className="text-xs text-text-muted">Programmes</dt>
        <dd className="font-serif text-lg tabular-nums">{live.length}</dd>
        <dd className="text-xs text-text-muted">{applying} applying · {applied} applied</dd>
      </div>
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        <dt className="text-xs text-text-muted">Next deadline</dt>
        <dd className="font-serif text-lg">{next ? formatDay(next.deadline) : '—'}</dd>
        <dd className="truncate text-xs text-text-muted">{next ? `${next.name} · ${daysWords(next.days_left!)}` : 'None coming up'}</dd>
      </div>
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        <dt className="text-xs text-text-muted">Applications ready</dt>
        <dd className="font-serif text-lg tabular-nums">
          {live.filter((p) => p.documents_total > 0 && p.documents_done === p.documents_total).length}
          <span className="text-sm text-text-muted"> of {live.filter((p) => p.documents_total > 0).length}</span>
        </dd>
        <dd className="text-xs text-text-muted">With every required document final</dd>
      </div>
      <div className="rounded-lg border border-border bg-surface px-3 py-2">
        <dt className="text-xs text-text-muted">Decisions</dt>
        <dd className="font-serif text-lg tabular-nums">{count('admitted')} <span className="text-sm text-text-muted">admitted</span></dd>
        <dd className="text-xs text-text-muted">{count('waitlisted')} waitlisted · {count('rejected')} rejected</dd>
      </div>
    </dl>
  )
}

function List({ country }: { country: 'us' | 'de' }) {
  const { preferences } = useAccount()
  const intake = preferences.intake?.[country]
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const pendingView = params.get('pending') === '1'
  const query = useProgrammes()
  const credits = useCreditSummaries(country === 'de')
  const accept = useAction((id: string) =>
    call(api.POST('/api/programmes/{programme_id}/accept', { params: { path: { programme_id: id } } })),
  )

  const [status, setStatus] = useState<Status | 'all'>('all')
  const [filters, setFilters] = useState<Filters>({ ...NONE, field: Boolean(preferences.study_field), intake: intake ? `${intake.term}-${intake.year}` : '' })
  const [open, setOpen] = useState(false)
  const [sort, setSort] = useState<Sort>('deadline')
  const [picked, setPicked] = useState<string[]>([])
  const [quick, setQuick] = useState(false)
  // Kept on this device, so the list opens the way it was left.
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'expanded'))
  const changeView = (next: View) => {
    localStorage.setItem(VIEW_KEY, next)
    setView(next)
  }
  const wide = useWide()
  const rates = useRates().data
  const convert: Convert = (amount, currency) => {
    const local = country === 'de' ? 'EUR' : 'USD'
    if (!amount || currency === local) return amount
    const rate = rates?.rates?.find((r) => r.base === currency && r.quote === local)
    return rate ? amount * Number(rate.rate) : null
  }
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }))

  const all = query.data?.programmes
  const shown = useMemo(() => (all ?? []).filter((p) => p.accepted !== pendingView), [all, pendingView])
  const filtered = shown.filter((p) => matches(p, filters, convert))
  const rows = sorted(status === 'all' ? filtered : filtered.filter((p) => p.status === status), sort, convert)
  const hidden = shown.length - filtered.length
  const count = (s: Status | 'all') => (s === 'all' ? filtered : filtered.filter((p) => p.status === s)).length

  const chips: { key: keyof Filters; text: string }[] = []
  if (filters.intake) chips.push({ key: 'intake', text: `Start: ${intakeLabel(filters.intake, country)}` })
  if (filters.discipline) chips.push({ key: 'discipline', text: `Discipline: ${filters.discipline}` })
  if (filters.degree) chips.push({ key: 'degree', text: `Degree: ${filters.degree}` })
  if (filters.language) chips.push({ key: 'language', text: `Language: ${filters.language}` })
  if (filters.route) chips.push({ key: 'route', text: `Route: ${filters.route === 'direct' ? 'Direct' : 'uni-assist'}` })
  if (filters.maxTuition) chips.push({ key: 'maxTuition', text: `Tuition up to ${filters.maxTuition}` })
  if (filters.field) chips.push({ key: 'field', text: `Matches my field: ${preferences.study_field}` })
  if (filters.q.trim()) chips.push({ key: 'q', text: `Search: ${filters.q.trim()}` })

  const toggle = (id: string) =>
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
  // A choice stays when a tab or a filter hides it.
  const chosen = picked.filter((id) => shown.some((p) => p.id === id))
  const total = shown.length

  return (
    <div className="space-y-3">
      <PageHead
        eyebrow={pendingView ? 'Found by research, waiting for you.' : 'Your shortlist.'}
        title={pendingView ? 'Pending from research' : 'Universities'}
        note={`${total} ${total === 1 ? 'programme' : 'programmes'} in ${
          country === 'us' ? 'United States' : countryName(country)
        } · private to you`}
      >
        {/* The "Pending from research" link returns with the research assistant. A pending list still opens at ?pending=1. */}
        {pendingView && (
          <Link to="/universities" className={headButton('ghost')}>
            <Sparkles aria-hidden className="size-4" />
            Back to programmes
          </Link>
        )}
        {!pendingView && (
          <button type="button" onClick={() => setQuick(true)} className={headButton('outline')}>
            Quick add
          </button>
        )}
        <Link to="/universities/new" className={headButton('primary')}>
          <Plus aria-hidden className="size-4" />
          Add programme
        </Link>
      </PageHead>
      {quick && <QuickAdd onClose={() => setQuick(false)} />}

      {query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <Loading />
      ) : !shown.length ? (
        <EmptyState
          icon={GraduationCap}
          title={pendingView ? 'Nothing is waiting' : `No programmes in ${countryName(country)} yet`}
          action={
            <Link to="/universities/new" className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-medium text-on-accent">
              Add a programme
            </Link>
          }
        >
          {pendingView
            ? 'The research assistant is not built yet, so nothing can arrive here and research cannot be started. Add programmes yourself for now.'
            : 'Add a programme with its deadline and requirements to start tracking it.'}
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {!pendingView &&
            (wide ? (
              <>
                <Overview rows={shown} />
                <Timeline programmes={shown} />
              </>
            ) : (
              // On a phone the list comes first; the summary opens on request.
              <details className="space-y-3">
                <summary className="flex min-h-11 cursor-pointer items-center rounded-lg border border-border bg-surface px-3 text-compact font-medium">
                  Summary and deadlines
                </summary>
                <Overview rows={shown} />
                <Timeline programmes={shown} />
              </details>
            ))}
          <nav aria-label="Status" className="flex gap-6 overflow-x-auto overflow-y-hidden border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {[{ value: 'all' as const, label: 'All' }, ...STAGES.filter((s) => CORE.includes(s.value) || count(s.value))].map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={status === s.value}
                onClick={() => setStatus(s.value)}
                className={`-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 text-sm ${
                  status === s.value ? 'border-text font-semibold text-text' : 'border-transparent text-text-muted'
                }`}
              >
                <span className="inline-flex items-baseline gap-2">
                  {s.label}
                  <span className="text-xs tabular-nums text-text-muted">{count(s.value)}</span>
                </span>
              </button>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-52 flex-1 sm:max-w-xs">
              <span className="sr-only">Search programme, university or specialization</span>
              <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" />
              <input
                type="search"
                value={filters.q}
                placeholder="Search programmes"
                onChange={(event) => set({ q: event.target.value })}
                className={`${controlClass} min-h-9 pl-9 text-compact`}
              />
            </label>
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 text-compact font-medium"
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              Filters
            </button>
            {/* With the panel open its fields already show these; only the search stays. */}
            {chips.filter((chip) => !open || chip.key === 'q').map((chip) => (
              <span key={chip.key} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-surface-muted px-3 text-compact">
                {chip.text}
                <button type="button" aria-label={`Remove filter ${chip.text}`} title={`Remove filter ${chip.text}`} onClick={() => set({ [chip.key]: '' })}>
                  <X aria-hidden className="size-4 text-text-muted" />
                </button>
              </span>
            ))}
            <div className="ml-auto flex flex-wrap items-center gap-3">
              <Segmented
                small
                label="View"
                value={view}
                options={[{ value: 'expanded', label: 'Expanded' }, { value: 'list', label: 'List' }]}
                onChange={changeView}
              />
              <label className="inline-flex items-center gap-2 text-compact text-text-muted">
                Sort
                <select
                  value={sort}
                  onChange={(event) => setSort(event.target.value as Sort)}
                  className="min-h-9 rounded-lg border border-border-strong bg-surface px-2 text-compact text-text"
                >
                  {SORTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              {chosen.length > 0 && <span className="text-compact text-text-muted">{chosen.length} selected</span>}
              {chosen.length < 2 && <span id="compare-hint" className="text-xs text-text-muted">Choose at least two programmes</span>}
              <button
                type="button"
                disabled={chosen.length < 2}
                title={chosen.length < 2 ? 'Choose at least two programmes' : undefined}
                aria-describedby={chosen.length < 2 ? 'compare-hint' : undefined}
                onClick={() => void navigate(`/universities/compare?ids=${chosen.join(',')}`)}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 text-compact font-medium disabled:opacity-50"
              >
                <Columns2 aria-hidden className="size-4" />
                Compare
              </button>
            </div>
          </div>
          {open && <FilterPanel filters={filters} set={set} programmes={shown} />}
          {hidden > 0 && (
            <p className="text-compact text-text-muted">
              {hidden} {hidden === 1 ? 'programme is' : 'programmes are'} hidden by filters.{' '}
              <button type="button" onClick={() => setFilters(NONE)} className="min-h-9 font-medium text-accent">
                Show all
              </button>
            </p>
          )}

          {rows.length && view === 'list' ? (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
              {rows.map((p) => (
                <Row
                  key={p.id}
                  p={p}
                  programme={rows.filter((o) => o.university.name === p.university.name).length > 1}
                  selected={picked.includes(p.id)}
                  toggle={() => toggle(p.id)}
                  canSelect={chosen.length < MAX_COMPARE}
                  onAccept={pendingView ? () => accept.mutate(p.id) : undefined}
                />
              ))}
            </ul>
          ) : rows.length ? (
            <ul className="space-y-3">
              {rows.map((p) => (
                <Card
                  credit={credits.data ? credits.data.find((c) => c.programme_id === p.id) ?? null : undefined}
                  key={p.id}
                  p={p}
                  selected={picked.includes(p.id)}
                  toggle={() => toggle(p.id)}
                  canSelect={chosen.length < MAX_COMPARE}
                  onAccept={pendingView ? () => accept.mutate(p.id) : undefined}
                />
              ))}
            </ul>
          ) : (
            <p className="rounded-lg border border-border bg-surface p-6 text-compact text-text-muted">
              Nothing matches these filters.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export function Universities() {
  const country = useAccount().preferences.country
  // Starting over when the country changes resets the filters to that country's intake.
  return <List key={country} country={country} />
}
