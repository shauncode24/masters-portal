import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Select, TextArea } from '../../components/form'
import { headButton, PageHead } from '../../components/layout'
import { Button, Field, Notice, ErrorState, Loading } from '../../components/ui'
import { api, call } from '../../lib/api'
import { COUNTRIES, TERMS, termName } from '../../lib/countries'
import { useAccount } from '../../lib/me'
import { asInput } from '../../lib/profile'
import {
  STAGES, useProgramme, useProgrammeChange, type ProgrammeDetail, type ProgrammeIn,
} from '../../lib/planner'

interface Draft {
  university_name: string
  country: string
  city: string
  website: string
  name: string
  degree: string
  discipline: string
  specialization: string
  duration_months: string
  language: string
  intake_term: string
  intake_year: string
  tuition_amount: string
  tuition_currency: string
  tuition_period: string
  fees_note: string
  route: string
  opens_on: string
  deadline: string
  official_url: string
  notes: string
  status: string
}

const s = (value: string | number | null | undefined) => (value === null || value === undefined ? '' : String(value))

function toDraft(p: ProgrammeDetail | undefined, country: string, intake?: { term: string; year: number }): Draft {
  return {
    university_name: p?.university.name ?? '',
    country: p?.university.country ?? country,
    city: s(p?.university.city),
    website: s(p?.university.website),
    name: p?.name ?? '',
    degree: s(p?.degree),
    discipline: s(p?.discipline),
    specialization: s(p?.specialization),
    duration_months: s(p?.duration_months),
    language: s(p?.language),
    intake_term: s(p ? p.intake_term : intake?.term),
    intake_year: s(p ? p.intake_year : intake?.year),
    tuition_amount: s(p?.tuition_amount),
    tuition_currency: p?.tuition_currency ?? (country === 'de' ? 'EUR' : 'USD'),
    tuition_period: p?.tuition_period ?? 'year',
    fees_note: s(p?.fees_note),
    route: p?.route ?? (country === 'de' ? 'uni_assist' : 'direct'),
    opens_on: s(p?.opens_on),
    deadline: s(p?.deadline),
    official_url: s(p?.official_url),
    notes: s(p?.notes),
    status: p?.status ?? 'interested',
  }
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <h2 className="font-serif text-lg font-medium">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </section>
  )
}

function FormBody({ existing }: { existing?: ProgrammeDetail }) {
  const { preferences } = useAccount()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(() =>
    toDraft(existing, preferences.country, preferences.intake?.[preferences.country]),
  )
  const field = (key: keyof Draft) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: event.target.value })),
  })

  const save = useProgrammeChange((body: ProgrammeIn) =>
    existing
      ? call(api.PATCH('/api/programmes/{programme_id}', { params: { path: { programme_id: existing.id } }, body }))
      : call(api.POST('/api/programmes', { body })),
  )

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate(asInput({ ...draft }) as ProgrammeIn, {
      onSuccess: (saved) => void navigate(`/universities/${saved.id}`),
    })
  }

  const here = existing ? `/universities/${existing.id}` : '/universities'
  return (
    <form onSubmit={submit} className="space-y-6">
      <PageHead
        eyebrow={<Link to={here} className="text-accent">← {existing ? existing.name : 'Universities'}</Link>}
        title={existing ? 'Edit programme' : 'Add programme'}
        note="Only the name and the university are needed. Add the rest when you find it; missing values are flagged, never guessed."
      >
        <Link to={here} className={headButton('outline')}>Cancel</Link>
        <button type="submit" disabled={save.isPending} className={headButton('dark')}>
          {save.isPending ? 'Saving…' : 'Save programme'}
        </button>
      </PageHead>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="University">
          <Field label="University" required {...field('university_name')} />
          <Select label="Country" {...field('country')}>
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </Select>
          <Field label="City" {...field('city')} />
          <Field label="Website" type="url" inputMode="url" {...field('website')} />
        </Section>

        <Section title="Programme">
          <div className="sm:col-span-2"><Field label="Programme name" required {...field('name')} /></div>
          <Field label="Degree" placeholder="MS, MSc, MEng" {...field('degree')} />
          <Field label="Discipline" placeholder="Computer Science" {...field('discipline')} />
          <Field label="Specialization" {...field('specialization')} />
          <Field label="Language" placeholder="English" {...field('language')} />
          <Field label="Duration in months" type="number" min={1} max={120} inputMode="numeric" {...field('duration_months')} />
          <Select label="Stage" {...field('status')}>
            {STAGES.map((st) => <option key={st.value} value={st.value}>{st.label}</option>)}
          </Select>
          <Select label="Intake term" {...field('intake_term')}>
            <option value="">Not set</option>
            {TERMS.map((t) => <option key={t} value={t}>{termName(t)}</option>)}
          </Select>
          <Field label="Intake year" type="number" min={2024} max={2040} inputMode="numeric" {...field('intake_year')} />
        </Section>

        <Section title="Cost">
          <Field label="Tuition" type="number" min={0} step="any" inputMode="decimal" {...field('tuition_amount')} />
          <Select label="Currency" {...field('tuition_currency')}>
            {['USD', 'EUR', 'INR'].map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Charged" {...field('tuition_period')}>
            <option value="year">Per year</option>
            <option value="semester">Per semester</option>
            <option value="total">For the whole programme</option>
          </Select>
          <div className="sm:col-span-2"><TextArea label="Fees and other costs" {...field('fees_note')} /></div>
        </Section>

        <Section title="Applying">
          <Select label="Route" {...field('route')}>
            <option value="direct">Direct to the university</option>
            <option value="uni_assist">uni-assist</option>
          </Select>
          <span />
          <Field label="Applications open" type="date" {...field('opens_on')} />
          <Field label="Deadline" type="date" {...field('deadline')} />
          <div className="sm:col-span-2"><Field label="Official page" type="url" inputMode="url" {...field('official_url')} /></div>
          <div className="sm:col-span-2"><TextArea label="Notes" {...field('notes')} /></div>
        </Section>
      </div>
      {save.error && <Notice tone="danger">{save.error.message}</Notice>}
      <Button type="submit" busy={save.isPending} className="lg:hidden">Save programme</Button>
    </form>
  )
}

export function NewProgramme() {
  return <FormBody />
}

export function EditProgramme() {
  const { id = '' } = useParams()
  const query = useProgramme(id)
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  if (!query.data) return <Loading />
  return <FormBody existing={query.data} />
}
