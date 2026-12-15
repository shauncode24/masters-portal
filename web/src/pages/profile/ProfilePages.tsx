// The profile tabs, the upload overview and the guided run through all sections.
import { Info, RotateCcw, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, NavLink, useNavigate, useParams } from 'react-router'
import { hasUnsavedChanges, saveAll } from '../../components/form'
import { headButton, PageHead, Stepper } from '../../components/layout'
import { ThemeToggle } from '../../components/ThemeToggle'
import { Button, ErrorState, Loading } from '../../components/ui'
import { APP_NAME } from '../../lib/config'
import { useAccount, useUpdateMe } from '../../lib/me'
import { useProfile, type Profile } from '../../lib/profile'
import { SectionLayout } from './SectionLayout'
import { profileTabs, SECTIONS, tabKey } from './sections'
import { Uploads } from './Uploads'

export function WithProfile({ children }: { children: (profile: Profile) => ReactNode }) {
  const profile = useProfile()
  if (profile.data) return children(profile.data)
  if (profile.error) {
    return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
  }
  return <Loading />
}

/** Short names for the tabs and the stepper. */
const SHORT: Record<string, string> = {
  personal: 'Personal',
  school10: '10th',
  school12: '12th',
  bachelor: 'B.Tech',
  syllabus: 'Syllabus',
  tests: 'Tests',
  aps: 'APS',
  sop: 'SOP',
  lor: 'LOR',
  experience: 'Experience',
  projects: 'Projects',
  preferences: 'Preferences',
}

const STATUS = { complete: 'Complete', partial: 'Started', empty: 'Not started' }

const leaving = () =>
  !hasUnsavedChanges() || window.confirm('You have changes that are not saved. Leave anyway?')

/** The state of a section as a dot; the words are for screen readers and the key below. */
function Dot({ status }: { status: keyof typeof STATUS }) {
  const style = {
    complete: 'bg-success',
    partial: 'bg-warning',
    empty: 'border border-border-strong',
  }
  return <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${style[status]}`} />
}

/** The meaning of the dots, shown on request. */
function Key() {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    const onPress = (event: PointerEvent) =>
      !container.current?.contains(event.target as Node) && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPress)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPress)
    }
  }, [open])

  return (
    <div ref={container} className="relative shrink-0">
      <button
        type="button"
        aria-label="What the dots mean"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex size-9 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
      >
        <Info aria-hidden className="size-4" />
      </button>
      {open && (
        <ul className="absolute top-full right-0 z-20 mt-1 w-40 space-y-2 rounded-xl border border-border bg-surface p-3 text-xs shadow-card">
          {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((status) => (
            <li key={status} className="flex items-center gap-2">
              <Dot status={status} />
              {STATUS[status]}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Tabs({ profile }: { profile: Profile }) {
  return (
    <div className="flex items-center gap-2 border-b border-border pb-2">
      <nav
        aria-label="Profile sections"
        className="relative flex min-w-0 flex-1 justify-between gap-0.5 overflow-x-auto"
      >
        {profileTabs(profile).map((section) => (
          <NavLink
            key={section.key}
            to={`/profile/${section.key}`}
            onClick={(event) => !leaving() && event.preventDefault()}
            className={({ isActive }) =>
              `inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-[13px] transition-colors duration-150 ${
                isActive
                  ? 'border-border bg-surface font-semibold shadow-card'
                  : 'border-transparent text-text-muted hover:bg-surface-muted'
              }`
            }
          >
            {SHORT[section.key] ?? section.label}
            <Dot status={section.status} />
            <span className="sr-only"> {STATUS[section.status]}</span>
          </NavLink>
        ))}
      </nav>
      <Key />
    </div>
  )
}

function ProfileHeader({
  profile,
  review,
  close,
}: {
  profile: Profile
  review: string | null
  close: () => void
}) {
  const { preferences } = useAccount()
  const step =
    tabKey(preferences.onboarding_step ?? '') ||
    profileTabs(profile).find((s) => s.status !== 'complete')?.key
  const guard = (event: { preventDefault: () => void }) => !leaving() && event.preventDefault()

  return (
    <div className="space-y-3">
      <PageHead
        eyebrow="Your master record."
        title={review ? `Review ${review}` : 'My Profile'}
        note="Comparisons, readiness checks and plans all read from here."
      >
        {review ? (
          <button type="button" onClick={close} className={headButton('outline')}>
            Close review
          </button>
        ) : (
          <>
            {step && (
              <Link to={`/onboarding/${step}`} onClick={guard} className={headButton('ghost')}>
                <RotateCcw aria-hidden className="size-4" />
                Guided setup
              </Link>
            )}
            <Link to="/profile/uploads" onClick={guard} className={headButton('outline')}>
              <Upload aria-hidden className="size-4" />
              Upload document
            </Link>
          </>
        )}
        <button type="button" onClick={saveAll} className={headButton('dark')}>
          Save changes
        </button>
      </PageHead>
      <Tabs profile={profile} />
    </div>
  )
}

export function SectionPage() {
  const { section: raw = '' } = useParams()
  const section = tabKey(raw)
  if (section !== raw || !SECTIONS[section]) {
    return <Navigate to={SECTIONS[section] ? `/profile/${section}` : '/profile'} replace />
  }

  return (
    <WithProfile>
      {(profile) => (
        <SectionLayout
          key={section}
          profile={profile}
          header={(review, close) => <ProfileHeader profile={profile} review={review} close={close} />}
        >
          {SECTIONS[section](profile)}
        </SectionLayout>
      )}
    </WithProfile>
  )
}

export function UploadsPage() {
  return <WithProfile>{(profile) => <Uploads profile={profile} />}</WithProfile>
}

function Step({ profile, section }: { profile: Profile; section: string }) {
  const navigate = useNavigate()
  const update = useUpdateMe()
  const tabs = profileTabs(profile)
  const keys = tabs.map((s) => s.key)
  const index = keys.indexOf(section)
  const current = tabs[index]
  const last = index === keys.length - 1

  // Braces matter: some browsers return a promise from scrollTo.
  useEffect(() => {
    document.title = `Set up your profile · ${APP_NAME}`
    window.scrollTo(0, 0)
  }, [section])

  function go(to: string | null) {
    if (!leaving()) return
    // Remembered so that setup can be resumed on any device.
    update.mutate({ onboarding_step: to })
    void navigate(to ? `/onboarding/${to}` : '/profile')
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 lg:px-8">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Let’s set up your profile</h1>
          <p className="text-sm text-text-muted">
            Every field and upload is optional. Step {index + 1} of {keys.length}: {current.label}.
          </p>
        </div>
        <ThemeToggle />
      </div>
      <Stepper
        label="Setup steps"
        items={tabs.map((s, i) => ({
          key: s.key,
          label: SHORT[s.key] ?? s.label,
          done: i < index,
          current: i === index,
          onClick: () => i !== index && go(s.key),
        }))}
      />
      <SectionLayout key={section} profile={profile}>
        {SECTIONS[section](profile)}
      </SectionLayout>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" disabled={index === 0} onClick={() => go(keys[index - 1])}>
          Back
        </Button>
        {!last && current.status === 'empty' && (
          <Button variant="secondary" onClick={() => go(keys[index + 1])}>
            Skip
          </Button>
        )}
        <Button onClick={() => go(last ? null : keys[index + 1])}>
          {last ? 'Finish' : 'Continue'}
        </Button>
        <Link
          to="/profile"
          onClick={(event) => !leaving() && event.preventDefault()}
          className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-accent"
        >
          Finish later
        </Link>
      </div>
    </main>
  )
}

export function Onboarding() {
  const { section: raw = '' } = useParams()
  const section = tabKey(raw)
  if (!SECTIONS[section]) return <Navigate to="/profile" replace />
  return <WithProfile>{(profile) => <Step profile={profile} section={section} />}</WithProfile>
}
