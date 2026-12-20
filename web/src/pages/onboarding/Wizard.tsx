// The setup wizard shown after the first sign-in: a header with the eleven steps, one centred
// column per step. Every step is optional and resumes where the person left off.
import { Check } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { hasUnsavedChanges } from '../../components/form'
import { Pill, Row, Rows } from '../../components/layout'
import { buttonClass, Card } from '../../components/ui'
import { APP_NAME } from '../../lib/config'
import { SETUP_DONE, useAccount, useUpdateMe } from '../../lib/me'
import { useSession } from '../../lib/session'
import type { Profile } from '../../lib/profile'
import { WithProfile } from '../profile/ProfilePages'
import { tabKey } from '../profile/sections'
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
  /** What is lost by skipping, said under the Skip button. */
  skip?: string
  render: (profile: Profile, nav: Nav) => ReactNode
}

const ALL_STEPS: StepDef[] = [
  {
    key: 'personal',
    label: 'Personal',
    skip: 'Skip and your name and passport validity cannot be checked.',
    render: (p, n) => <PersonalStep profile={p} nav={n} />,
  },
  {
    key: 'school10',
    skip: 'Skip and your 10th result is missing from your record.',
    label: '10th',
    render: (p, n) => <SchoolStep key="school10" profile={p} nav={n} level="school10" />,
  },
  {
    key: 'school12',
    skip: 'Skip and your 12th result is missing from your record.',
    label: '12th',
    render: (p, n) => <SchoolStep key="school12" profile={p} nav={n} level="school12" />,
  },
  {
    key: 'bachelor',
    label: 'B.Tech',
    skip: 'Without marks, grade requirements cannot be checked.',
    render: (p, n) => <BachelorStep profile={p} nav={n} />,
  },
  {
    key: 'syllabus',
    label: 'Syllabus',
    skip: 'Without it, your courses cannot be matched to prerequisites.',
    render: (p, n) => <SyllabusStep profile={p} nav={n} />,
  },
  {
    key: 'tests',
    label: 'Tests',
    skip: 'Without scores, test requirements cannot be checked.',
    render: (p, n) => <TestsStep profile={p} nav={n} />,
  },
  {
    key: 'aps',
    label: 'APS',
    skip: 'Programmes that ask for APS will show it as missing.',
    render: (p, n) => <ApsStep profile={p} nav={n} />,
  },
  {
    key: 'letters',
    label: 'SOP/LOR',
    skip: 'Application checklists will show these as missing.',
    render: (p, n) => <LettersStep profile={p} nav={n} />,
  },
  {
    key: 'experience',
    skip: 'Work experience requirements cannot be checked.',
    label: 'Experience',
    render: (p, n) => <EntryStep key="experience" profile={p} nav={n} kind="experience" />,
  },
  {
    key: 'projects',
    skip: 'Projects will be missing from your record.',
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
  sections,
  index,
  go,
  later,
}: {
  steps: StepDef[]
  sections: Profile['sections']
  index: number
  go: (key: string) => void
  later: () => void
}) {
  // What is really filled in, not how far the person has clicked: a skipped step is not done.
  const status = (key: string) => sections.find((s) => s.key === key)?.status
  const filled = STEPS.filter((s) => status(s.key) === 'complete').length
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface">
      <div className="mx-auto w-full max-w-[1040px] px-5 pt-3 pb-3">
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
            {filled} of {STEPS.length} filled in
          </span>
        </div>
        <ol aria-label="Setup steps" className="grid gap-2" style={{ gridTemplateColumns: `repeat(${STEPS.length}, minmax(0, 1fr))` }}>
          {STEPS.map((step, i) => {
            const done = status(step.key) === 'complete'
            const current = i === index
            return (
              <li key={step.key} aria-current={current ? 'step' : undefined} className="min-w-0">
                <button
                  type="button"
                  onClick={() => !current && go(step.key)}
                  className="group block w-full text-left"
                  aria-label={`${step.label}${done ? ', filled in' : ''}`}
                >
                  <span
                    aria-hidden
                    className={`block h-1 rounded-full ${
                      current ? 'bg-text' : done ? 'bg-accent' : 'bg-border'
                    }`}
                  />
                  <span
                    className={`mt-2 hidden items-center gap-1 text-xs whitespace-nowrap md:flex ${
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
    update.mutate({ onboarding_step: to && to !== 'done' ? to : SETUP_DONE })
    void navigate(to ? `/onboarding/${to}` : '/')
  }
  const goTo = (key: string) => leaving() && go(key)

  const nav: Nav = {
    index,
    first: index === 0,
    last: index === STEPS.length - 1,
    back: () => leaving() && go(STEPS[index - 1].key),
    skip: () => leaving() && go(STEPS[index + 1].key),
    skipNote: STEPS[index].skip,
    next: () => go(index === STEPS.length - 1 ? 'done' : STEPS[index + 1].key),
  }

  return (
    <div className="min-h-dvh bg-background">
      <Header steps={STEPS} sections={profile.sections} index={index} go={goTo} later={() => leaving() && go(null)} />
      <main>{STEPS[index].render(profile, nav)}</main>
    </div>
  )
}

const RESULT = { complete: 'Filled in', partial: 'Started', empty: 'Not filled in' }

/** Shown after the last step: what was saved and what is still empty. */
function Summary({ profile }: { profile: Profile }) {
  const country = useAccount().preferences.country
  const steps = stepsFor(country)
  const status = (key: string) => profile.sections.find((s) => s.key === key)?.status ?? 'empty'
  const filled = steps.filter((s) => status(s.key) === 'complete').length
  return (
    <main className="mx-auto w-full max-w-[506px] px-5 py-8">
      <h1 className="font-serif text-2xl leading-tight font-medium tracking-tight">Setup finished</h1>
      <p className="mt-2 text-compact text-text-muted">
        {filled} of {steps.length} sections are filled in. Add the rest from My Profile whenever you like.
      </p>
      <Card className="mt-4 py-2! [&_ul]:border-b-0">
      <Rows>
        {steps.map((step) => (
          <Row
            key={step.key}
            label={
              <Link to={`/profile/${tabKey(step.key)}`} className="inline-flex min-h-11 items-center text-accent">
                {step.label}
              </Link>
            }
          >
            <Pill tone={status(step.key) === 'complete' ? 'success' : status(step.key) === 'partial' ? 'warning' : 'neutral'}>
              {RESULT[status(step.key)]}
            </Pill>
          </Row>
        ))}
      </Rows>
      </Card>
      <Link to="/" className={`${buttonClass()} mt-5 w-full`}>
        Go to dashboard
      </Link>
    </main>
  )
}

export function Onboarding() {
  const { section: raw = '' } = useParams()
  const section = stepKey(raw)
  const country = useAccount().preferences.country
  if (raw === 'done') {
    return <WithProfile>{(profile) => <Summary profile={profile} />}</WithProfile>
  }
  if (!stepsFor(country).some((s) => s.key === section)) return <Navigate to="/onboarding/personal" replace />
  if (section !== raw) return <Navigate to={`/onboarding/${section}`} replace />
  return <WithProfile>{(profile) => <Wizard profile={profile} section={section} />}</WithProfile>
}
