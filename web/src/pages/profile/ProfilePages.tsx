// The profile tabs, the upload overview and the guided run through all sections.
import { Info, RotateCcw, TriangleAlert } from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, NavLink, useLocation, useParams } from 'react-router'
import { saveAll } from '../../components/form'
import { headButton, PageHead } from '../../components/layout'
import { ErrorState, Loading } from '../../components/ui'
import { sectionCauses } from '../../lib/attention'
import { useDismissed } from '../../lib/dismissed'
import { resumeStep, useAccount } from '../../lib/me'
import { useProfile, type Profile } from '../../lib/profile'
import { useActiveInView } from '../../lib/useActiveInView'
import { SectionLayout } from './SectionLayout'
import { TabCheck } from './TabCheck'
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

const STATUS = { complete: 'Complete', partial: 'Started', empty: 'Not started', check: 'To check' }
const MEANING = {
  complete: 'Complete: filled in, not checked by a university',
  partial: 'Started',
  empty: 'Not started',
  check: 'To check: values read from a document, or a figure that does not add up',
}

/** Related tabs sit together, with a line between the groups. */
const GROUPS = [
  { label: 'Personal and school', keys: ['personal', 'school10', 'school12'] },
  { label: 'Degree', keys: ['bachelor', 'syllabus'] },
  { label: 'Tests and certificates', keys: ['tests', 'aps'] },
  { label: 'Letters', keys: ['sop', 'lor'] },
  { label: 'Background', keys: ['experience', 'projects'] },
  { label: 'Plans', keys: ['preferences'] },
]


/** The state of a section as a dot; the words are for screen readers and the key below. */
function Dot({ status }: { status: keyof typeof STATUS }) {
  if (status === 'check') return <TriangleAlert aria-hidden className="size-3 shrink-0 text-warning" />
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
        aria-label="What the dots mean" title="What the dots mean"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex size-9 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
      >
        <Info aria-hidden className="size-4" />
      </button>
      {open && (
        <ul className="absolute top-full right-0 z-20 mt-1 w-64 space-y-2 rounded-lg border border-border bg-surface p-3 text-xs shadow-card">
          {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((status) => (
            <li key={status} className="flex items-center gap-2">
              <Dot status={status} />
              <span className="flex-1">{MEANING[status]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Tabs({ profile }: { profile: Profile }) {
  const strip = useActiveInView<HTMLElement>(useLocation().pathname)
  useDismissed()
  const tabs = profileTabs(profile)
  const causes = sectionCauses(profile)
  return (
    <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-[5] -mt-3 flex items-center gap-2 border-b border-border bg-background py-2 lg:top-12">
      <nav
        ref={strip}
        aria-label="Profile sections"
        className="relative flex min-w-0 flex-1 justify-between gap-1 overflow-x-auto"
      >
        {GROUPS.filter((group) => tabs.some((t) => group.keys.includes(t.key))).map((group) => (
          <div
            key={group.label}
            role="group"
            aria-label={group.label}
            className="flex shrink-0 gap-0.5 border-border-strong not-first:border-l not-first:pl-1"
          >
            {tabs.filter((t) => group.keys.includes(t.key)).map((section) => {
              const status = causes.has(section.key) ? 'check' : section.status
              const tab = (
                <NavLink
                  to={`/profile/${section.key}`}
                  title={status === 'check' ? undefined : MEANING[status]}
                  className={({ isActive }) =>
                    `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg border border-b-2 px-2 text-compact transition-colors duration-150 lg:min-h-9 ${
                      isActive
                        ? 'border-border border-b-accent bg-surface font-semibold shadow-card'
                        : 'border-transparent text-text-muted hover:bg-surface-muted'
                    }`
                  }
                >
                  {SHORT[section.key] ?? section.label}
                  <Dot status={status} />
                  <span className="sr-only"> {STATUS[status]}</span>
                </NavLink>
              )
              const open = causes.get(section.key)
              return open ? (
                <TabCheck key={section.key} label={section.label} causes={open}>
                  {tab}
                </TabCheck>
              ) : (
                <Fragment key={section.key}>{tab}</Fragment>
              )
            })}
          </div>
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
    tabKey(resumeStep(preferences.onboarding_step) ?? '') ||
    profileTabs(profile).find((s) => s.status !== 'complete')?.key

  return (
    // No wrapper: the tabs can only stick while their parent is on screen.
    <>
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
              <Link to={`/onboarding/${step}`} className={headButton('ghost')}>
                <RotateCcw aria-hidden className="size-4" />
                Guided setup
              </Link>
            )}
            {preferences.country === 'de' && (
              <Link to="/profile/credits" className={headButton('outline')}>
                ECTS and topics
              </Link>
            )}
          </>
        )}
        <span className="hidden [body:has(form[data-dirty=true])_&]:contents">
          <button type="button" onClick={saveAll} className={headButton('primary')}>
            Save changes
          </button>
        </span>
      </PageHead>
      <Tabs profile={profile} />
    </>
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
      {(profile) => !profile.sections.some((s) => s.key === section || (section === 'sop' || section === 'lor') && s.key === 'letters') && section !== 'other' ? (
        // A section of the country that is switched off (the APS certificate in US mode).
        <Navigate to="/profile" replace />
      ) : (
        <SectionLayout
          key={section}
          section={section}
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
