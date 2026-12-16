// The setup wizard shown after the first sign-in: a header with the eleven steps, one centred
// column per step. Every step is optional and resumes where the person left off.
import { Check } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { hasUnsavedChanges } from '../../components/form'
import { APP_NAME } from '../../lib/config'
import { SETUP_DONE, useAccount, useUpdateMe } from '../../lib/me'
import { useSession } from '../../lib/session'
import type { Profile } from '../../lib/profile'
import { WithProfile } from '../profile/ProfilePages'
import type { Nav } from './parts'
import {
  ApsStep,
  BachelorStep,
  EntryStep,
  LettersStep,
  PersonalStep,
  PreferencesStep,
  SchoolStep,
  SyllabusStep,
  TestsStep,
} from './steps'

interface StepDef {
  /** The key the API uses for its completeness list. */
  key: string
  label: string
  render: (profile: Profile, nav: Nav) => ReactNode
}

const ALL_STEPS: StepDef[] = [
  { key: 'personal', label: 'Personal', render: (p, n) => <PersonalStep profile={p} nav={n} /> },
  {
    key: 'school10',
    label: '10th',
    render: (p, n) => <SchoolStep key="school10" profile={p} nav={n} level="school10" />,
  },
  {
    key: 'school12',
    label: '12th',
    render: (p, n) => <SchoolStep key="school12" profile={p} nav={n} level="school12" />,
  },
  { key: 'bachelor', label: 'B.Tech', render: (p, n) => <BachelorStep profile={p} nav={n} /> },
  { key: 'syllabus', label: 'Syllabus', render: (p, n) => <SyllabusStep profile={p} nav={n} /> },
  { key: 'tests', label: 'Tests', render: (p, n) => <TestsStep profile={p} nav={n} /> },
  { key: 'aps', label: 'APS', render: (p, n) => <ApsStep profile={p} nav={n} /> },
  { key: 'letters', label: 'SOP/LOR', render: (p, n) => <LettersStep profile={p} nav={n} /> },
  {
    key: 'experience',
    label: 'Experience',
    render: (p, n) => <EntryStep key="experience" profile={p} nav={n} kind="experience" />,
  },
  {
    key: 'projects',
    label: 'Projects',
    render: (p, n) => <EntryStep key="projects" profile={p} nav={n} kind="project" />,
  },
  { key: 'preferences', label: 'Preferences', render: (_p, n) => <PreferencesStep nav={n} /> },
]

/** The steps for the country the toggle is on: the German-only step is not there in US mode. */
export const stepsFor = (country: 'us' | 'de') => ALL_STEPS.filter((s) => country === 'de' || s.key !== 'aps')

/** Old links and saved steps say "sop" or "lor" for the combined step. */
const stepKey = (key: string) => (key === 'sop' || key === 'lor' ? 'letters' : key)

const leaving = () =>
  !hasUnsavedChanges() || window.confirm('You have changes that are not saved. Leave anyway?')

function Header({
  steps: STEPS,
  index,
  go,
  later,
}: {
  steps: StepDef[]
  index: number
  go: (key: string) => void
  later: () => void
}) {
  const percent = Math.round((index / STEPS.length) * 100)
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface">
      <div className="mx-auto w-full max-w-[1040px] px-5 pt-2.5 pb-2.5">
        <div className="mb-2 flex items-center justify-between gap-3 text-xs text-text-muted">
          <p className="flex items-center gap-3">
            <span>
              Step {index + 1} of {STEPS.length} ·{' '}
              <span className="font-semibold text-text">{STEPS[index].label}</span>
            </span>
          </p>
          <span className="flex items-center gap-3">
            <button type="button" onClick={later} className="hover:text-text">
              Finish later
            </button>
            {percent}% done
          </span>
        </div>
        <ol aria-label="Setup steps" className="grid gap-2" style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` }}>
          {STEPS.map((step, i) => {
            const done = i < index
            const current = i === index
            return (
              <li key={step.key} aria-current={current ? 'step' : undefined} className="min-w-0">
                <button
                  type="button"
                  onClick={() => !current && go(step.key)}
                  className="group block w-full text-left"
                  aria-label={`${step.label}${done ? ', done' : ''}`}
                >
                  <span
                    aria-hidden
                    className={`block h-1 rounded-full ${
                      current ? 'bg-text' : done ? 'bg-accent' : 'bg-border'
                    }`}
                  />
                  <span
                    className={`mt-1.5 hidden items-center gap-1 text-[11px] whitespace-nowrap md:flex ${
                      current ? 'font-semibold text-text' : done ? 'text-accent' : 'text-text-muted'
                    }`}
                  >
                    {done && <Check aria-hidden className="size-3 shrink-0" />}
                    <span>{step.label}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </header>
  )
}

function Wizard({ profile, section }: { profile: Profile; section: string }) {
  const navigate = useNavigate()
  const update = useUpdateMe()
  const { display_name: name, preferences } = useAccount()
  const STEPS = stepsFor(preferences.country)
  const index = STEPS.findIndex((s) => s.key === section)
  const { session } = useSession()

  useEffect(() => {
    document.title = `Set up your profile · ${APP_NAME}`
    window.scrollTo(0, 0)
  }, [section])

  // The name given at sign-up becomes the display name the first time the wizard opens.
  const given = session?.user.user_metadata?.name
  useEffect(() => {
    if (!name && typeof given === 'string' && given.trim()) {
      update.mutate({ display_name: given.trim() })
    }
    // Once per session is enough; the account refetch then has a name.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [given])

  function go(to: string | null) {
    // Remembered so that setup can be resumed on any device.
    update.mutate({ onboarding_step: to ?? SETUP_DONE })
    void navigate(to ? `/onboarding/${to}` : '/')
  }
  const goTo = (key: string) => leaving() && go(key)

  const nav: Nav = {
    index,
    first: index === 0,
    last: index === STEPS.length - 1,
    back: () => leaving() && go(STEPS[index - 1].key),
    skip: () => leaving() && go(STEPS[index + 1].key),
    next: () => go(index === STEPS.length - 1 ? null : STEPS[index + 1].key),
  }

  return (
    <div className="min-h-dvh bg-background">
      <Header steps={STEPS} index={index} go={goTo} later={() => leaving() && go(null)} />
      <main>{STEPS[index].render(profile, nav)}</main>
    </div>
  )
}

export function Onboarding() {
  const { section: raw = '' } = useParams()
  const section = stepKey(raw)
  const country = useAccount().preferences.country
  if (!stepsFor(country).some((s) => s.key === section)) return <Navigate to="/onboarding/personal" replace />
  if (section !== raw) return <Navigate to={`/onboarding/${section}`} replace />
  return <WithProfile>{(profile) => <Wizard profile={profile} section={section} />}</WithProfile>
}
