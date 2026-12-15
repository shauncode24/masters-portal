// The profile overview, one section on its own, and the guided run through all of them.
import { ChevronLeft, Circle, CircleCheck, CircleDot } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { hasUnsavedChanges } from '../../components/form'
import { Button, buttonClass, Card, ErrorState, Loading } from '../../components/ui'
import { useUpdateMe } from '../../lib/me'
import { useProfile, type Profile } from '../../lib/profile'
import { SectionLayout } from './SectionLayout'
import { SECTIONS, sectionOf } from './sections'

function WithProfile({ children }: { children: (profile: Profile) => ReactNode }) {
  const profile = useProfile()
  if (profile.data) return children(profile.data)
  if (profile.error) {
    return <ErrorState error={profile.error} onRetry={() => void profile.refetch()} />
  }
  return <Loading />
}

const STATUS = {
  complete: { icon: CircleCheck, text: 'Complete', tone: 'text-success' },
  partial: { icon: CircleDot, text: 'Started', tone: 'text-warning' },
  empty: { icon: Circle, text: 'Not started', tone: 'text-text-muted' },
}

function Overview({ profile, resume }: { profile: Profile; resume: string | null | undefined }) {
  const done = profile.sections.filter((s) => s.status === 'complete').length
  const missing = profile.uploads.filter((u) => !u.uploaded)

  return (
    <div className="space-y-4">
      <Card>
        <p className="text-sm">
          {done} of {profile.sections.length} sections complete. Everything is optional and shared
          between both countries.
        </p>
        <Link to={`/onboarding/${resume ?? profile.sections[0].key}`} className={buttonClass()}>
          {resume ? 'Resume guided setup' : 'Set up step by step'}
        </Link>
      </Card>

      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {profile.sections.map((section) => {
          const { icon: Icon, text, tone } = STATUS[section.status]
          return (
            <li key={section.key}>
              <Link
                to={`/profile/${section.key}`}
                className="flex min-h-16 items-center gap-3 rounded-lg border border-border bg-surface px-4"
              >
                <Icon aria-hidden className={`size-5 shrink-0 ${tone}`} />
                <span>
                  <span className="block text-sm font-semibold">{section.label}</span>
                  <span className="block text-xs text-text-muted">{text}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>

      <Card title="Uploads">
        <p className="text-sm text-text-muted">
          {profile.uploads.length - missing.length} uploaded, {missing.length} missing.
        </p>
        <ul className="divide-y divide-border">
          {profile.uploads.map((upload) => (
            <li key={upload.slot}>
              <Link
                to={`/profile/${sectionOf(upload.slot)}`}
                className="flex min-h-11 items-center justify-between gap-3 text-sm"
              >
                <span>{upload.label}</span>
                <span className="flex shrink-0 items-center gap-1 text-xs text-text-muted">
                  {upload.uploaded ? (
                    <CircleCheck aria-hidden className="size-4 text-success" />
                  ) : (
                    <Circle aria-hidden className="size-4" />
                  )}
                  {upload.uploaded ? 'Uploaded' : 'Missing'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {profile.documents.some((d) => d.slot === 'other') && (
          <Link to="/profile/other" className={buttonClass('secondary')}>
            Other files
          </Link>
        )}
      </Card>
    </div>
  )
}

export function ProfileOverview({ resume }: { resume: string | null | undefined }) {
  return <WithProfile>{(profile) => <Overview profile={profile} resume={resume} />}</WithProfile>
}

const leaving = () =>
  !hasUnsavedChanges() || window.confirm('You have changes that are not saved. Leave anyway?')

export function SectionPage() {
  const { section = '' } = useParams()
  if (!SECTIONS[section]) return <Navigate to="/profile" replace />

  return (
    <WithProfile>
      {(profile) => (
        <div className="space-y-3">
          <Link
            to="/profile"
            onClick={(event) => !leaving() && event.preventDefault()}
            className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent"
          >
            <ChevronLeft aria-hidden className="size-4" />
            All sections
          </Link>
          <SectionLayout key={section} profile={profile}>
            {SECTIONS[section](profile)}
          </SectionLayout>
        </div>
      )}
    </WithProfile>
  )
}

function Step({ profile, section }: { profile: Profile; section: string }) {
  const navigate = useNavigate()
  const update = useUpdateMe()
  const keys = profile.sections.map((s) => s.key)
  const index = keys.indexOf(section)
  const current = profile.sections[index]
  const last = index === keys.length - 1

  // Braces matter: some browsers return a promise from scrollTo.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [section])

  function go(to: string | null) {
    if (!leaving()) return
    // Remembered so that setup can be resumed on any device.
    update.mutate({ onboarding_step: to })
    void navigate(to ? `/onboarding/${to}` : '/profile')
  }

  return (
    <div className="space-y-4">
      <div className="max-w-2xl space-y-1">
        <p className="text-sm text-text-muted">
          Step {index + 1} of {keys.length}: {current.label}
        </p>
        {/* The words above carry the same information. */}
        <div aria-hidden className="h-2 overflow-hidden rounded-lg bg-border">
          <div className="h-full bg-accent" style={{ width: `${((index + 1) / keys.length) * 100}%` }} />
        </div>
        <p className="text-xs text-text-muted">
          Type or upload. Everything is optional, and you can stop at any point and come back.
        </p>
      </div>
      <SectionLayout key={section} profile={profile}>
        {SECTIONS[section](profile)}
      </SectionLayout>
      <div className="flex max-w-2xl flex-wrap justify-between gap-2">
        <Button variant="secondary" disabled={index === 0} onClick={() => go(keys[index - 1])}>
          Back
        </Button>
        <Link
          to="/profile"
          onClick={(event) => !leaving() && event.preventDefault()}
          className={buttonClass('secondary')}
        >
          Finish later
        </Link>
        <Button onClick={() => go(last ? null : keys[index + 1])}>
          {last ? 'Finish' : current.status === 'empty' ? 'Skip' : 'Next'}
        </Button>
      </div>
    </div>
  )
}

export function Onboarding() {
  const { section = '' } = useParams()
  if (!SECTIONS[section]) return <Navigate to="/profile" replace />
  return <WithProfile>{(profile) => <Step profile={profile} section={section} />}</WithProfile>
}
