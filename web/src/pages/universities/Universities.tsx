import { Columns2, GraduationCap, Plus, SlidersHorizontal, Sparkles, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CountryToggle } from '../../components/CountryToggle'
import { headButton, PageHead } from '../../components/layout'
import { DaysLeft, EligibilityBar, StatusPill } from '../../components/planner'
import { Button, controlClass, EmptyState, ErrorState, Loading } from '../../components/ui'
import { api, call } from '../../lib/api'
import { countryName, termName } from '../../lib/countries'
import { useAccount } from '../../lib/me'
import {
  formatDay, formatMoney, periodLabel, SETTLED, STAGES, useAction, useProgrammes, type ProgrammeRow,
  type Status,
} from '../../lib/planner'
import { useWide } from '../../lib/useWide'

const GRID = 'lg:grid lg:grid-cols-[2rem_minmax(0,1fr)_7.5rem_5.5rem_7rem_7rem_minmax(9rem,12rem)] lg:items-center lg:gap-x-4'
const MAX_COMPARE = 4
// Shown even when empty; later stages appear once something is in them.
const CORE: Status[] = ['interested', 'shortlisted', 'researching', 'preparing', 'submitted']

interface Filters {
  intake: string
  discipline: string
  degree: string
  language: string
  route: string
  maxTuition: string
  q: string
}
const NONE: Filters = { intake: '', discipline: '', degree: '', language: '', route: '', maxTuition: '', q: '' }

const intakeKey = (p: ProgrammeRow) => (p.intake_term && p.intake_year ? `${p.intake_term}-${p.intake_year}` : '')
const intakeLabel = (key: string) => {
  const [term, year] = key.split('-')
  return `${termName(term as never)} ${year}`
}

/** Tuition per year, so programmes billed by semester or in total can be compared with a limit. */
function yearly(p: ProgrammeRow) {
  if (p.tuition_amount === null) return null
  const n = Number(p.tuition_amount)
  if (p.tuition_period === 'semester') return n * 2
  if (p.tuition_period === 'total') return p.duration_months ? (n / p.duration_months) * 12 : n
  return n
}

function matches(p: ProgrammeRow, f: Filters) {
  const q = f.q.trim().toLowerCase()
  const tuition = yearly(p)
  return (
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
  const select = (label: string, key: keyof Filters, options: { value: string; label: string }[]) => (
    <label className="block space-y-1 text-xs text-text-muted">
      {label}
      <select
        value={filters[key]}
        onChange={(event) => set({ [key]: event.target.value })}
        className={`${controlClass} min-h-9 text-[13px] text-text`}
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
    <div className="grid gap-3 rounded-xl border border-border bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="block space-y-1 text-xs text-text-muted sm:col-span-2 lg:col-span-4">
        Search programme, university or specialization
        <input
          type="search"
          value={filters.q}
          onChange={(event) => set({ q: event.target.value })}
          className={`${controlClass} min-h-9 text-[13px] text-text`}
        />
      </label>
      {select('Intake', 'intake', unique(programmes.map(intakeKey)).map((v) => ({ value: v, label: intakeLabel(v) })))}
      {select('Discipline', 'discipline', plain(programmes.map((p) => p.discipline)))}
      {select('Degree', 'degree', plain(programmes.map((p) => p.degree)))}
      {select('Language', 'language', plain(programmes.map((p) => p.language)))}
      {select('Route', 'route', [{ value: 'direct', label: 'Direct' }, { value: 'uni_assist', label: 'uni-assist' }])}
      <label className="block space-y-1 text-xs text-text-muted">
        Tuition up to, per year
        <input
          type="number"
          min={0}
          inputMode="numeric"
          value={filters.maxTuition}
          onChange={(event) => set({ maxTuition: event.target.value })}
          className={`${controlClass} min-h-9 text-[13px] text-text`}
        />
      </label>
    </div>
  )
}

function Tuition({ p }: { p: ProgrammeRow }) {
  const money = formatMoney(p.tuition_amount, p.tuition_currency)
  return money ? (
    <span className="tabular-nums">{money} <span className="text-text-muted">{periodLabel(p.tuition_period)}</span></span>
  ) : (
    <span className="text-[13px] text-warning">Not added</span>
  )
}

function Row({
  p, selected, toggle, canSelect, onAccept,
}: { p: ProgrammeRow; selected: boolean; toggle: () => void; canSelect: boolean; onAccept?: () => void }) {
  const settled = SETTLED.includes(p.status)
  const title = `${p.name}, ${p.university.name}`
  return (
    <li className={`relative border-b border-border py-4 max-lg:space-y-2 ${GRID}`}>
      <input
        type="checkbox"
        aria-label={`Compare ${title}`}
        checked={selected}
        disabled={!selected && !canSelect}
        onChange={toggle}
        className="absolute top-4 left-0 size-4 accent-accent lg:static"
      />
      <div className="min-w-0 max-lg:pl-7">
        <Link to={`/universities/${p.id}`} className="block text-[15px] font-medium hover:underline">
          {p.name}
        </Link>
        <p className="text-[13px] text-text-muted">
          {p.university.name}
          {p.intake_term && p.intake_year ? ` · ${termName(p.intake_term)} ${p.intake_year}` : ''}
          {p.recheck && <span className="text-warning"> · recheck</span>}
        </p>
      </div>
      <div className="flex justify-between gap-3 text-sm max-lg:pl-7 lg:block">
        <span className="text-text-muted lg:hidden">Tuition</span>
        <Tuition p={p} />
      </div>
      <div className="flex justify-between gap-3 text-sm max-lg:pl-7 lg:block">
        <span className="text-text-muted lg:hidden">Route</span>
        <span>{p.route === 'direct' ? 'Direct' : 'uni-assist'}</span>
      </div>
      <div className="flex justify-between gap-3 text-sm max-lg:pl-7 lg:block">
        <span className="text-text-muted lg:hidden">Deadline</span>
        <span className="text-right lg:text-left">
          <span className="block tabular-nums">{p.deadline ? formatDay(p.deadline) : <span className="text-[13px] text-warning">Not added</span>}</span>
          <DaysLeft days={p.days_left} settled={settled} />
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 max-lg:pl-7">
        <span className="text-sm text-text-muted lg:hidden">Status</span>
        {onAccept ? (
          <Button variant="secondary" className="min-h-8 px-3 text-xs" onClick={onAccept}>Accept</Button>
        ) : (
          <StatusPill status={p.status} />
        )}
      </div>
      <div className="max-lg:pl-7"><EligibilityBar eligibility={p.eligibility} /></div>
    </li>
  )
}

function List({ country }: { country: 'us' | 'de' }) {
  const { preferences } = useAccount()
  const intake = preferences.intake?.[country]
  const wide = useWide()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const pendingView = params.get('pending') === '1'
  const query = useProgrammes(country)
  const accept = useAction((id: string) =>
    call(api.POST('/api/programmes/{programme_id}/accept', { params: { path: { programme_id: id } } })),
  )

  const [status, setStatus] = useState<Status | 'all'>('all')
  const [filters, setFilters] = useState<Filters>({ ...NONE, intake: intake ? `${intake.term}-${intake.year}` : '' })
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }))

  const all = query.data?.programmes
  const shown = useMemo(() => (all ?? []).filter((p) => p.accepted !== pendingView), [all, pendingView])
  const filtered = shown.filter((p) => matches(p, filters))
  const rows = status === 'all' ? filtered : filtered.filter((p) => p.status === status)
  const count = (s: Status | 'all') => (s === 'all' ? filtered : filtered.filter((p) => p.status === s)).length

  const chips: { key: keyof Filters; text: string }[] = []
  if (filters.intake) chips.push({ key: 'intake', text: `Intake: ${intakeLabel(filters.intake)}` })
  if (filters.discipline) chips.push({ key: 'discipline', text: `Discipline: ${filters.discipline}` })
  if (filters.degree) chips.push({ key: 'degree', text: `Degree: ${filters.degree}` })
  if (filters.language) chips.push({ key: 'language', text: `Language: ${filters.language}` })
  if (filters.route) chips.push({ key: 'route', text: `Route: ${filters.route === 'direct' ? 'Direct' : 'uni-assist'}` })
  if (filters.maxTuition) chips.push({ key: 'maxTuition', text: `Tuition up to ${filters.maxTuition}` })
  if (filters.q.trim()) chips.push({ key: 'q', text: `Search: ${filters.q.trim()}` })

  const toggle = (id: string) =>
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
  const chosen = picked.filter((id) => rows.some((p) => p.id === id))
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
        {!wide && <CountryToggle />}
        <Link
          to={pendingView ? '/universities' : '/universities?pending=1'}
          className={headButton('ghost')}
        >
          <Sparkles aria-hidden className="size-4" />
          {pendingView ? 'Back to programmes' : `Pending from research · ${query.data?.pending ?? 0}`}
        </Link>
        <Link to="/universities/new" className={headButton('dark')}>
          <Plus aria-hidden className="size-4" />
          Add programme
        </Link>
      </PageHead>

      {query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <Loading />
      ) : !shown.length ? (
        <EmptyState
          icon={GraduationCap}
          title={pendingView ? 'Nothing is waiting' : `No programmes in ${countryName(country)} yet`}
          action={
            pendingView ? undefined : (
              <Link to="/universities/new" className="inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-sm font-medium text-on-accent">
                Add a programme
              </Link>
            )
          }
        >
          {pendingView
            ? 'Programmes the research assistant finds will wait here until you accept them.'
            : 'Add a programme with its deadline and requirements to start tracking it.'}
        </EmptyState>
      ) : (
        <div className="space-y-3">
          <nav aria-label="Status" className="flex gap-6 overflow-x-auto border-b border-border">
            {[{ value: 'all' as const, label: 'All' }, ...STAGES.filter((s) => CORE.includes(s.value) || count(s.value))].map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={status === s.value}
                onClick={() => setStatus(s.value)}
                className={`-mb-px inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 text-sm ${
                  status === s.value ? 'border-text font-semibold text-text' : 'border-transparent text-text-muted'
                }`}
              >
                {s.label}
                <span className="text-xs tabular-nums text-text-muted">{count(s.value)}</span>
              </button>
            ))}
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 text-[13px] font-medium"
            >
              <SlidersHorizontal aria-hidden className="size-4" />
              Filters
            </button>
            {chips.map((chip) => (
              <span key={chip.key} className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-surface-muted px-3 text-[13px]">
                {chip.text}
                <button type="button" aria-label={`Remove filter ${chip.text}`} onClick={() => set({ [chip.key]: '' })}>
                  <X aria-hidden className="size-3.5 text-text-muted" />
                </button>
              </span>
            ))}
            <div className="ml-auto flex items-center gap-3">
              {chosen.length > 0 && <span className="text-[13px] text-text-muted">{chosen.length} selected</span>}
              <button
                type="button"
                disabled={chosen.length < 2}
                onClick={() => void navigate(`/universities/compare?ids=${chosen.join(',')}`)}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 text-[13px] font-medium disabled:opacity-50"
              >
                <Columns2 aria-hidden className="size-4" />
                Compare
              </button>
            </div>
          </div>
          {open && <FilterPanel filters={filters} set={set} programmes={shown} />}

          <div>
            <div className={`hidden border-b border-border pb-2 text-xs text-text-muted ${GRID}`}>
              <span />
              <span>Programme</span>
              <span>Tuition</span>
              <span>Route</span>
              <span>Deadline</span>
              <span>Status</span>
              <span>Eligibility</span>
            </div>
            {rows.length ? (
              <ul>
                {rows.map((p) => (
                  <Row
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
              <p className="border-b border-border py-6 text-[13px] text-text-muted">
                Nothing matches these filters.
              </p>
            )}
          </div>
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
