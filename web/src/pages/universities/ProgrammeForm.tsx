import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useActiveInView } from '../../lib/useActiveInView'
import { useWide } from '../../lib/useWide'
import { ChoiceField, FixedField, Select, TextArea } from '../../components/form'
import { headButton, PageHead } from '../../components/layout'
import { Button, ErrorState, Field, Loading, Notice, UrlField } from '../../components/ui'
import { api, call, fieldErrors } from '../../lib/api'
import { countryName, termOptions } from '../../lib/countries'
import { useAccount } from '../../lib/me'
import { asInput } from '../../lib/profile'
import {
  confirmingSubmit, GPA_SCALES, POLICIES, STAGES, useProgramme, useProgrammeChange, type ProgrammeDetail, type ProgrammeIn,
} from '../../lib/planner'
import { ExamFields, examsBody, toExams } from './ExamFields'

// Every field of the form, as the text typed into it.
const KEYS = [
  'university_name', 'country', 'city', 'website', 'logo_url', 'ranking',
  'name', 'degree', 'department', 'discipline', 'specialization', 'duration_months', 'language',
  'intake_term', 'intake_year', 'credits', 'credit_unit', 'status', 'official_url',
  'min_gpa', 'gpa_scale', 'pass_grade', 'grade_note', 'background_note', 'gre_policy', 'gmat_policy',
  'aps_required', 'test_note', 'work_experience_months', 'work_experience_note',
  'opens_on', 'deadline', 'document_deadline', 'lor_deadline', 'test_score_deadline',
  'scholarship_deadline', 'decision_date',
  'route', 'portal_name', 'portal_url', 'portal_username', 'reference', 'submitted_on',
  'fee_amount', 'fee_currency', 'fee_status', 'fee_paid_on',
  'tuition_currency', 'tuition_amount', 'tuition_period', 'semester_contribution',
  'living_cost_monthly', 'funds_proof_amount', 'funds_note', 'fees_note',
  'thesis_requirement', 'thesis_note', 'internship_option', 'internship_note', 'fit_note', 'notes',
] as const
type Key = (typeof KEYS)[number]
type Draft = Record<Key, string>

const s = (value: string | number | boolean | null | undefined) =>
  value === null || value === undefined ? '' : String(value)

/** What changes with the country, so a new programme starts with the usual answers. */
const defaults = (country: string) => ({
  route: country === 'de' ? 'uni_assist' : 'direct',
  tuition_currency: country === 'de' ? 'EUR' : 'USD',
  fee_currency: country === 'de' ? 'EUR' : 'USD',
  credit_unit: country === 'de' ? 'ects' : 'credit_hours',
})

function toDraft(p: ProgrammeDetail | undefined, country: string, intake?: { term: string; year: number }, field?: string | null): Draft {
  const d = defaults(p?.university.country ?? country)
  const blank = Object.fromEntries(KEYS.map((k) => [k, ''])) as Draft
  if (!p) {
    return {
      ...blank, country, ...d, tuition_period: country === 'de' ? 'semester' : 'year', status: 'interested',
      fee_status: 'unpaid', discipline: s(field), intake_term: s(intake?.term), intake_year: s(intake?.year),
    }
  }
  const { university: u, ...rest } = p
  const flat: Record<string, unknown> = { ...rest, university_name: u.name, country: u.country, city: u.city, website: u.website, logo_url: u.logo_url, ranking: u.ranking }
  return Object.fromEntries(KEYS.map((k) => [k, s(flat[k] as string | null)])) as Draft
}

interface SectionDef {
  id: string
  title: string
  blurb: string
  keys: Key[]
  /** Holds a field that is needed before saving. */
  required?: boolean
}

const SECTIONS: SectionDef[] = [
  { id: 'university', required: true, title: 'University', blurb: 'Where it is and how to recognise it.', keys: ['university_name', 'country', 'city', 'website', 'logo_url', 'ranking'] },
  {
    id: 'programme', required: true, title: 'Programme', blurb: 'Degree, length, language, credits and when it starts.',
    keys: ['name', 'degree', 'department', 'discipline', 'specialization', 'duration_months', 'language', 'intake_term', 'intake_year', 'credits', 'official_url'],
  },
  {
    id: 'admission', title: 'Admission requirements', blurb: 'Grade, tests, APS, background and experience they ask for.',
    keys: ['min_gpa', 'gpa_scale', 'pass_grade', 'grade_note', 'background_note', 'gre_policy', 'gmat_policy', 'aps_required', 'test_note', 'work_experience_months', 'work_experience_note'],
  },
  {
    id: 'dates', title: 'Deadlines', blurb: 'Every date that matters; each one shows in the calendar.',
    keys: ['opens_on', 'deadline', 'document_deadline', 'lor_deadline', 'test_score_deadline', 'scholarship_deadline', 'decision_date'],
  },
  {
    id: 'application', title: 'Application', blurb: 'Where you apply, the account you used, the fee and the confirmation.',
    keys: ['portal_name', 'portal_url', 'portal_username', 'fee_amount', 'fee_paid_on', 'reference', 'submitted_on'],
  },
  {
    id: 'money', title: 'Money', blurb: 'Tuition and living costs; the programme page adds them up against your budget.',
    keys: ['tuition_amount', 'semester_contribution', 'living_cost_monthly', 'funds_proof_amount', 'funds_note', 'fees_note'],
  },
  {
    id: 'fit', title: 'Programme fit', blurb: 'Thesis, internship and what makes it right for you.',
    keys: ['thesis_requirement', 'thesis_note', 'internship_option', 'internship_note', 'fit_note', 'notes'],
  },
]

/** The two fields a programme cannot be saved without. */
const NEEDED: string[] = ['university_name', 'name']

/** What is filled in, with the required field counted apart from the optional ones. */
function progress(def: SectionDef, draft: Record<string, string>) {
  const needed = def.keys.filter((k) => NEEDED.includes(k))
  const optional = def.keys.filter((k) => !NEEDED.includes(k) && k !== 'country')
  return {
    missing: needed.some((k) => draft[k].trim() === ''),
    required: needed.length > 0,
    done: optional.filter((k) => draft[k] !== '').length,
    of: optional.length,
  }
}

function Section({
  def, index, open, onToggle, count, children,
}: { def: SectionDef; index: number; open: boolean; onToggle: () => void; count: ReturnType<typeof progress>; children: ReactNode }) {
  const id = useId()
  const complete = !count.missing && count.done === count.of
  const counters = (
    <>
      {count.required && (
        <span className={`block ${count.missing ? 'text-warning' : 'text-success'}`}>{count.missing ? 'Required detail missing' : 'Required details complete'}</span>
      )}
      <span className="block">Optional {count.done} of {count.of}</span>
    </>
  )
  return (
    <section id={`sec-${def.id}`} className="scroll-mt-32 rounded-2xl border border-border bg-surface">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex min-h-16 w-full items-center gap-3 p-4 text-left sm:px-6"
        >
          <span
            aria-hidden
            className={`inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium ${
              complete ? 'bg-success text-on-accent' : 'bg-surface-muted text-text-muted'
            }`}
          >
            {complete ? <Check className="size-4" /> : index + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-serif text-lg font-medium">{def.title}</span>
              <span className={`text-xs ${def.required ? 'font-medium text-text' : 'font-normal text-text-muted'}`}>
                {def.required ? 'Required' : 'Optional'}
              </span>
            </span>
            <span className="block text-compact font-normal text-text-muted">{def.blurb}</span>
            <span className="mt-1 block text-xs font-normal text-text-muted tabular-nums sm:hidden">{counters}</span>
          </span>
          <span className="hidden shrink-0 text-right text-xs font-normal text-text-muted tabular-nums sm:block">{counters}</span>
          <ChevronDown aria-hidden className={`size-5 shrink-0 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      <div id={id} hidden={!open} className="grid gap-4 border-t border-border p-4 md:grid-cols-2 sm:p-6">
        {children}
      </div>
    </section>
  )
}

const wide = (node: ReactNode) => <div className="md:col-span-2">{node}</div>

function FormBody({ existing }: { existing?: ProgrammeDetail }) {
  const { preferences } = useAccount()
  const navigate = useNavigate()
  const start = useRef(toDraft(existing, preferences.country, preferences.intake?.[preferences.country], preferences.study_field))
  const [draft, setDraft] = useState<Draft>(start.current)
  // What counts as saved. It moves to the draft while saving, so leaving the page afterwards is not blocked.
  const [base, setBase] = useState<Draft>(start.current)
  const wideScreen = useWide()
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      // Below the desktop one section is open at a time.
      SECTIONS.map((def, i) => [def.id, wideScreen ? i < 2 || (!!existing && def.keys.some((k) => start.current[k] !== '')) : i === 0]),
    ),
  )
  const [exams, setExams] = useState(() => toExams(existing?.requirements ?? []))
  const [baseExams, setBaseExams] = useState(exams)
  const examsChanged = JSON.stringify(examsBody(exams)) !== JSON.stringify(examsBody(baseExams))
  const dirty = examsChanged || JSON.stringify(draft) !== JSON.stringify(base)

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))
  const field = (key: Key) => ({
    error: errors[key],
    value: draft[key],
    onChange: (event: { target: { value: string } }) => set({ [key]: event.target.value }),
  })

  const country = draft.country as 'us' | 'de'
  const de = country === 'de'

  const save = useProgrammeChange((body: ProgrammeIn) =>
    confirmingSubmit((confirm_submit) =>
      existing
        ? call(api.PATCH('/api/programmes/{programme_id}', { params: { path: { programme_id: existing.id } }, body: { ...body, confirm_submit } }))
        : call(api.POST('/api/programmes', { body: { ...body, confirm_submit } })),
    ),
  )

  const errors = fieldErrors(save.error)

  function submit(event: FormEvent) {
    event.preventDefault()
    const before = base
    setBase(draft)
    const beforeExams = baseExams
    setBaseExams(exams)
    // Sent only when changed, so a plain save never touches the requirements.
    const body = { ...(asInput({ ...draft }) as ProgrammeIn), ...(examsChanged ? { exams: examsBody(exams) } : {}) }
    save.mutate(body as ProgrammeIn, {
      onSuccess: (saved) => void navigate(`/universities/${saved.id}`, { state: { saved: true } }),
      onError: (error) => {
        setBase(before)
        setBaseExams(beforeExams)
        // A closed section would hide the message under its field.
        const wrong = Object.keys(fieldErrors(error))
        const opened = SECTIONS.filter((def) => def.keys.some((k) => wrong.includes(k))).map((def) => [def.id, true])
        setOpen((o) => ({ ...o, ...Object.fromEntries(opened) }))
      },
    })
  }

  // The section being read is the last one whose heading has passed the top of the screen.
  const [current, setCurrent] = useState(SECTIONS[0].id)
  const strip = useActiveInView<HTMLDivElement>(current)
  useEffect(() => {
    const onScroll = () => {
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      const passed = SECTIONS.filter((def) => (document.getElementById(`sec-${def.id}`)?.getBoundingClientRect().top ?? Infinity) <= 160)
      setCurrent((atEnd && window.scrollY > 0 ? SECTIONS.at(-1)! : (passed.at(-1) ?? SECTIONS[0])).id)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  function jump(id: string) {
    setOpen((o) => (wideScreen ? { ...o, [id]: true } : { [id]: true }))
    requestAnimationFrame(() => document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const count = (def: SectionDef) => progress(def, draft)
  const toggle = (id: string) => setOpen((o) => (wideScreen ? { ...o, [id]: !o[id] } : { [id]: !o[id] }))
  const here = existing ? `/universities/${existing.id}` : '/universities'
  const needed = [
    draft.university_name.trim() === '' && 'university name',
    draft.name.trim() === '' && 'programme name',
  ].filter(Boolean)
  const ready = !needed.length
  const policySelect = (key: 'gre_policy' | 'gmat_policy', label: string) => (
    <Select label={label} {...field(key)}>
      <option value="">Not checked yet</option>
      {POLICIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
    </Select>
  )

  return (
    <form onSubmit={submit} data-dirty={dirty} className="space-y-6 [&_input]:scroll-mb-40 [&_select]:scroll-mb-40 [&_textarea]:scroll-mb-40 [&_input]:text-compact [&_select]:text-compact [&_textarea]:text-compact [&_input]:min-h-9 [&_select]:min-h-9 [&_label]:text-xs">
      <PageHead
        plain
        eyebrow={<Link to={here} className="text-accent">← {existing ? existing.name : 'Universities'}</Link>}
        title={existing ? 'Edit programme' : 'Add a programme'}
        note="Only the university and the programme name are needed. Fill in the rest as you find it; anything left empty is flagged on the programme page, never guessed."
      />

      <nav aria-label="Sections" className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-[5] -mx-4 -mt-2 bg-background px-4 lg:top-12 lg:mx-0 lg:px-0">
        <div ref={strip} className="relative overflow-x-auto py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <ol className="flex">
            {SECTIONS.map((def, i) => {
              const n = count(def)
              const complete = !n.missing && n.done === n.of
              const active = current === def.id
              return (
                <li key={def.id} className="relative min-w-44 flex-1">
                  {/* The line back to the step before. It stops short of both dots. */}
                  {i > 0 && <span aria-hidden className="absolute top-2.5 right-[calc(50%+0.875rem)] h-px w-[calc(100%-1.75rem)] bg-border-strong" />}
                  <button
                    type="button"
                    onClick={() => jump(def.id)}
                    aria-current={active ? 'step' : undefined}
                    className="group relative flex w-full flex-col items-center gap-0.5 px-1 text-center text-xs leading-tight"
                  >
                    <span
                      aria-hidden
                      className={`mb-0.5 inline-flex size-5 items-center justify-center rounded-full border font-medium tabular-nums ${
                        active
                          ? 'border-accent bg-accent text-on-accent'
                          : complete
                            ? 'border-success bg-success text-on-accent'
                            : 'border-border-strong bg-surface text-text-muted group-hover:border-accent'
                      }`}
                    >
                      {complete && !active ? <Check className="size-3" /> : i + 1}
                    </span>
                    <span className="whitespace-nowrap">
                      <span className={active ? 'font-semibold text-text' : 'text-text-muted'}>{def.title}</span>
                      <span className={`ml-1.5 tabular-nums ${n.missing ? 'text-warning' : n.done === n.of ? 'text-success' : 'text-text-muted'}`}>
                        {n.missing ? 'Required' : `${n.done}/${n.of}`}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      </nav>

      <div className="min-w-0 space-y-4">
        <Section def={SECTIONS[0]} index={0} open={open.university} onToggle={() => toggle('university')} count={count(SECTIONS[0])}>
          {wide(<Field label="University (required)" required placeholder="Technical University of Munich" {...field('university_name')} />)}
          <FixedField label="Country" value={countryName(country)} />
          <Field label="City" {...field('city')} />
          <Field label="Ranking (#)" type="number" min={1} max={10000} inputMode="numeric" hint="From the ranking you follow, for example QS." {...field('ranking')} />
          <UrlField label="Website" {...field('website')} />
          <UrlField label="Logo address" hint="Optional. Right-click the logo on their site and copy the image address." {...field('logo_url')} />
        </Section>

        <Section def={SECTIONS[1]} index={1} open={open.programme} onToggle={() => toggle('programme')} count={count(SECTIONS[1])}>
          {wide(<Field label="Programme name (required)" required placeholder="Computer Science" {...field('name')} />)}
          <ChoiceField label="Degree" options={['MS', 'M.Sc.', 'MEng', 'M.Eng.', 'MA', 'MBA', 'MTech']} {...field('degree')} />
          <Field label="Department or faculty" placeholder="School of Computation, Information and Technology" {...field('department')} />
          <Field label="Discipline" placeholder="Computer Science" {...field('discipline')} />
          <Field label="Specialization or track" placeholder="Machine learning" {...field('specialization')} />
          <Field label="Duration in months" type="number" min={1} max={120} inputMode="numeric" hint="Two years is 24." {...field('duration_months')} />
          <ChoiceField label="Language of instruction" options={['English', 'German', 'English and German']} {...field('language')} />
          <Select label={de ? 'Start semester' : 'Start term'} {...field('intake_term')}>
            <option value="">Not set</option>
            {termOptions(country).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
          <Field label="Start year" type="number" min={2024} max={2040} inputMode="numeric" {...field('intake_year')} />
          <Field label={de ? 'Credits (ECTS)' : 'Credits'} type="number" min={0} step="any" inputMode="decimal" {...field('credits')} />
          <Select label="Credit type" {...field('credit_unit')}>
            <option value="ects">ECTS</option>
            <option value="credit_hours">Credit hours</option>
          </Select>
          {wide(<UrlField label="Official programme page" {...field('official_url')} />)}
          <Select label="Stage" hint="Where your application stands." {...field('status')}>
            {STAGES.map((st) => <option key={st.value} value={st.value}>{st.label}</option>)}
          </Select>
        </Section>

        <Section def={SECTIONS[2]} index={2} open={open.admission} onToggle={() => toggle('admission')} count={count(SECTIONS[2])}>
          {wide(<ExamFields country={country} exams={exams} onChange={setExams} />)}
          <Field
            label="Minimum grade asked" type="number" min={0} step="any" inputMode="decimal"
            hint="Compared with your CGPA on the programme page." {...field('min_gpa')}
          />
          <Select label="Written on" {...field('gpa_scale')}>
            <option value="">Not set</option>
            {GPA_SCALES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
          </Select>
          {(de || draft.gpa_scale === 'de') &&
            wide(
              <Field
                label="Lowest passing grade on your own scale" type="number" min={0} step="any" inputMode="decimal"
                hint="Used to turn your CGPA into the German grade (modified Bavarian formula). For a 10-point scale this is often 4."
                {...field('pass_grade')}
              />,
            )}
          {wide(<TextArea label="How they convert your grade" placeholder="e.g. the university uses the uni-assist conversion, or asks for a top 30% rank" {...field('grade_note')} />)}
          {wide(<TextArea label="Required background" placeholder="e.g. 30 ECTS in computer science, 15 in mathematics. Then check below whether your B.Tech covers it." {...field('background_note')} />)}
          {policySelect('gre_policy', 'GRE')}
          {policySelect('gmat_policy', 'GMAT')}
          {de && (
            <Select label="APS certificate" hint="Needed by most German universities for applicants from India." {...field('aps_required')}>
              <option value="">Not checked yet</option>
              <option value="true">Required</option>
              <option value="false">Not required</option>
            </Select>
          )}
          {wide(<TextArea label="Other notes on tests" placeholder="Anything else about tests, e.g. which certificates replace IELTS" {...field('test_note')} />)}
          <Field label="Work experience asked (months)" type="number" min={0} max={240} inputMode="numeric" {...field('work_experience_months')} />
          <Field label="About that" placeholder="e.g. internships count" {...field('work_experience_note')} />
        </Section>

        <Section def={SECTIONS[3]} index={3} open={open.dates} onToggle={() => toggle('dates')} count={count(SECTIONS[3])}>
          <Field label="Applications open" type="date" {...field('opens_on')} />
          <Field label="Application deadline" type="date" {...field('deadline')} />
          <Field label="Documents due" type="date" {...field('document_deadline')} />
          <Field label="Recommendation letters due" type="date" {...field('lor_deadline')} />
          <Field label="Test scores due" type="date" {...field('test_score_deadline')} />
          <Field label="Scholarship deadline" type="date" {...field('scholarship_deadline')} />
          <Field label="Decision expected" type="date" {...field('decision_date')} />
        </Section>

        <Section def={SECTIONS[4]} index={4} open={open.application} onToggle={() => toggle('application')} count={count(SECTIONS[4])}>
          <Select label="How you apply" {...field('route')}>
            <option value="direct">Directly to the university</option>
            <option value="uni_assist">Through uni-assist</option>
          </Select>
          <ChoiceField label="Portal" options={['uni-assist', 'TUMonline', 'Direct portal', 'Common App', 'Email']} placeholder={de ? 'Campus portal' : 'Portal name'} {...field('portal_name')} />
          {wide(<UrlField label="Portal link" {...field('portal_url')} />)}
          {wide(
            <Field
              label="Account on the portal" placeholder="The email or username you registered with"
              hint="Only a reference to find the account again. Never type a password here." autoComplete="off" {...field('portal_username')}
            />,
          )}
          <Field label="Application fee" type="number" min={0} step="any" inputMode="decimal" {...field('fee_amount')} />
          <Select label="Fee currency" {...field('fee_currency')}>
            {['USD', 'EUR', 'INR'].map((c) => <option key={c}>{c}</option>)}
          </Select>
          <Select label="Fee status" {...field('fee_status')}>
            <option value="unpaid">Not paid</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
          </Select>
          <Field label="Paid on" type="date" {...field('fee_paid_on')} />
          <Field label="Submitted on" type="date" {...field('submitted_on')} />
          <Field label="Confirmation number" {...field('reference')} />
        </Section>

        <Section def={SECTIONS[5]} index={5} open={open.money} onToggle={() => toggle('money')} count={count(SECTIONS[5])}>
          <Select label="Currency for these costs" {...field('tuition_currency')}>
            {['USD', 'EUR', 'INR'].map((c) => <option key={c}>{c}</option>)}
          </Select>
          <span className="hidden md:block" />
          <Field label="Tuition" type="number" min={0} step="any" inputMode="decimal" hint={de ? 'Many German public universities charge 0.' : undefined} {...field('tuition_amount')} />
          <Select label="Charged" {...field('tuition_period')}>
            <option value="year">Per year</option>
            <option value="semester">Per semester</option>
            <option value="total">For the whole programme</option>
          </Select>
          <Field
            label={de ? 'Semester contribution (per semester)' : 'Mandatory fees (per semester)'} type="number" min={0} step="any" inputMode="decimal"
            hint={de ? 'The Semesterbeitrag. Often the only cost at a public university.' : undefined} {...field('semester_contribution')}
          />
          <Field label="Living costs per month" type="number" min={0} step="any" inputMode="decimal" {...field('living_cost_monthly')} />
          <Field
            label={de ? 'Blocked account (Sperrkonto) amount' : 'Proof of funds amount'} type="number" min={0} step="any" inputMode="decimal"
            hint={de ? 'The visa asks you to show this much in a blocked account.' : 'The amount on the I-20 financial documents.'} {...field('funds_proof_amount')}
          />
          <Field label="About the funds proof" placeholder={de ? 'Provider, deadline to open it' : 'Bank, sponsor'} {...field('funds_note')} />
          {wide(<TextArea label="Other fees and costs" placeholder="Health insurance, deposits, transit pass" {...field('fees_note')} />)}
          {wide(<p className="text-xs text-text-muted">Scholarships and assistantships are added on the programme page, under Money.</p>)}
        </Section>

        <Section def={SECTIONS[6]} index={6} open={open.fit} onToggle={() => toggle('fit')} count={count(SECTIONS[6])}>
          <Select label="Thesis or project" {...field('thesis_requirement')}>
            <option value="">Not checked yet</option>
            <option value="thesis">Thesis</option>
            <option value="project">Project</option>
            <option value="either">Thesis or project</option>
            <option value="none">Neither</option>
          </Select>
          <Field label="About that" placeholder="Length, when it starts" {...field('thesis_note')} />
          <Select label="Internship" {...field('internship_option')}>
            <option value="">Not checked yet</option>
            <option value="required">Required</option>
            <option value="optional">Possible</option>
            <option value="none">Not offered</option>
          </Select>
          <Field label="About that" placeholder="Paid or credited, in which semester" {...field('internship_note')} />
          {wide(<TextArea label="Why it fits" placeholder="Courses, groups and professors are added on the programme page, under Fit." {...field('fit_note')} />)}
          {wide(<TextArea label="Notes" {...field('notes')} />)}
        </Section>
      </div>

      {save.error && <Notice tone="danger">{save.error.message}</Notice>}

      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 -mx-4 border-t border-border bg-surface px-4 lg:bottom-0 lg:mx-0 lg:rounded-lg lg:border">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 [&_button]:flex-1 sm:[&_button]:flex-none">
          <p className="min-w-0 flex-1 basis-full text-xs text-text-muted sm:basis-0 sm:text-compact">
            {!ready ? `Add the ${needed.join(' and ')} to save.` : dirty ? 'Not saved yet.' : 'No changes.'}
          </p>
          <Link to={here} className={headButton('outline')}>Cancel</Link>
          <Button type="submit" busy={save.isPending} disabled={!ready || (!!existing && !dirty)}>
            {existing ? 'Save changes' : 'Add programme'}
          </Button>
        </div>
      </div>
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
