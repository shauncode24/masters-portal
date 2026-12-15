// The syllabus: the files, a check of which section belongs to which subject, each subject's
// syllabus text, and prerequisite areas suggested from keywords. Nothing is linked silently:
// a code match is shown for review and anything weaker waits for you.
import { ChevronDown, LoaderCircle, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Documents } from '../../components/profile/Documents'
import { Pill } from '../../components/layout'
import { Panel, rowControl } from '../../components/rows'
import { Button, ErrorState, Loading, Notice } from '../../components/ui'
import type { Profile } from '../../lib/profile'
import {
  courseLabel,
  useConfirm,
  useLink,
  useSection,
  useSplitAgain,
  useSyllabus,
  type CourseRow,
  type Overview,
  type Section,
} from '../../lib/syllabus'

const pages = (s: Pick<Section, 'page_start' | 'page_end'>) =>
  s.page_start === s.page_end ? `page ${s.page_start}` : `pages ${s.page_start}–${s.page_end}`

const sectionName = (s: Pick<Section, 'code' | 'title'>) =>
  [s.code, s.title].filter(Boolean).join(' · ') || 'Untitled section'

/** The original wording of one section, loaded when opened. */
export function SectionText({ id, open }: { id: string; open: boolean }) {
  const section = useSection(id, open)
  if (!open) return null
  if (section.isPending) return <Loading label="Loading the syllabus text" />
  if (section.error) return <ErrorState error={section.error} onRetry={() => void section.refetch()} />
  return (
    <div className="space-y-1 rounded-lg bg-surface-muted px-3 py-2.5">
      <p className="text-xs text-text-muted">
        {sectionName(section.data)} — {pages(section.data)} of {section.data.document_title}
      </p>
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed">
        {section.data.body || 'This section has no text under its heading.'}
      </pre>
    </div>
  )
}

/** A toggle with the section's text under it, for one linked section. */
function Expand({ section, label }: { section: Section; label?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-9 items-center gap-1.5 text-[13px] font-medium text-accent"
      >
        <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        {label ?? sectionName(section)}
      </button>
      <SectionText id={section.id} open={open} />
    </div>
  )
}

/** The syllabus of one saved subject, or a flag that it has none. For the subject rows. */
export function CourseSyllabus({ courseId }: { courseId: string }) {
  const syllabus = useSyllabus()
  const data = syllabus.data
  // Nothing to say until a syllabus has been split, so a plain profile stays uncluttered.
  if (!data || data.counts.sections === 0) return null
  const course = data.courses.find((c) => c.id === courseId)
  if (!course) return null
  const linked = data.sections.filter((s) => course.section_ids.includes(s.id))
  if (linked.length === 0) {
    return (
      <p className="text-xs text-text-muted">
        <Pill tone={course.status === 'to_confirm' ? 'warning' : 'neutral'}>
          {course.status === 'to_confirm' ? 'Syllabus to confirm' : 'No syllabus'}
        </Pill>
      </p>
    )
  }
  return (
    <div>
      {linked.map((s) => (
        <Expand key={s.id} section={s} label={`Syllabus: ${sectionName(s)}`} />
      ))}
    </div>
  )
}

function SubjectSelect({
  value,
  courses,
  onChange,
  label,
  busy,
}: {
  value: string
  courses: CourseRow[]
  onChange: (courseId: string | null) => void
  label: string
  busy?: boolean
}) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={busy}
      onChange={(event) => onChange(event.target.value || null)}
      className={`${rowControl} sm:max-w-72`}
    >
      <option value="">No subject</option>
      {courses.map((c) => (
        <option key={c.id} value={c.id}>
          Sem {c.semester}: {courseLabel(c)}
        </option>
      ))}
    </select>
  )
}

function Files({ overview, profile }: { overview: Overview; profile: Profile }) {
  const again = useSplitAgain()
  return (
    <Panel
      title="Syllabus files"
      note="A semester booklet or the whole degree syllabus. It is cut at course-code headings, then each section is matched to a subject on your marksheets."
    >
      <div className="space-y-3 py-2">
        <Documents profile={profile} slot="syllabus" title="Syllabus files" rename prominent />
        {overview.files.map((file) => (
          <div key={file.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {file.extraction === 'queued' ? (
              <span role="status" className="flex items-center gap-2 text-text-muted">
                <LoaderCircle aria-hidden className="size-4 animate-spin" />
                Splitting {file.title}. A long syllabus can take a few minutes.
              </span>
            ) : (
              <>
                <span className="text-text-muted">
                  {file.title}: {file.note ?? `${file.sections} sections`}
                </span>
                <button
                  type="button"
                  disabled={again.isPending}
                  onClick={() => again.mutate(file.id)}
                  className="inline-flex min-h-9 items-center gap-1 text-[13px] font-medium text-accent"
                >
                  <RefreshCw aria-hidden className="size-4" />
                  Split again
                </button>
              </>
            )}
          </div>
        ))}
        {again.error && <Notice tone="danger">{again.error.message}</Notice>}
        <p className="text-xs text-text-muted">
          Splitting again keeps every section you have decided on.
        </p>
      </div>
    </Panel>
  )
}

function Row({ section, overview }: { section: Section; overview: Overview }) {
  const link = useLink()
  const confirm = useConfirm()
  const suggested = overview.courses.find((c) => c.id === section.suggested_course_id)
  const linked = overview.courses.find((c) => c.id === section.course_id)
  const error = link.error ?? confirm.error
  const busy = link.isPending || confirm.isPending
  const choose = (courseId: string | null) => link.mutate({ id: section.id, courseId })

  return (
    <li className="space-y-2 border-b border-border py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 text-sm font-medium">{sectionName(section)}</p>
        <span className="text-xs text-text-muted">{pages(section)}</span>
        {section.status === 'suggested' && <Pill tone="warning">Needs your confirmation</Pill>}
        {section.status === 'unmatched' && <Pill tone="neutral">No subject</Pill>}
        {section.status === 'auto' && <Pill tone="accent">Same course code</Pill>}
        {section.status === 'confirmed' && <Pill tone="success">Confirmed</Pill>}
      </div>
      {section.status === 'suggested' && suggested && (
        <p className="text-sm">
          Looks like <strong className="font-medium">{courseLabel(suggested)}</strong> (semester{' '}
          {suggested.semester}
          {section.method === 'name' && section.score
            ? `, names ${Math.round(Number(section.score) * 100)}% alike`
            : ', same code but a different name'}
          ).
        </p>
      )}
      {section.status === 'unmatched' && (
        <p className="text-sm text-text-muted">
          {section.decided
            ? 'You left this one without a subject.'
            : 'Nothing on your marksheets looks like this. Pick the subject, or leave it.'}
        </p>
      )}
      {linked && section.status !== 'unmatched' && (
        <p className="text-sm text-text-muted">Linked to {courseLabel(linked)}.</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {section.status === 'suggested' && (
          <Button className="min-h-9! px-3 text-[13px]" busy={confirm.isPending} onClick={() => confirm.mutate(section.id)}>
            Yes, that subject
          </Button>
        )}
        {section.status === 'auto' && (
          <Button variant="secondary" className="min-h-9! px-3 text-[13px]" busy={confirm.isPending} onClick={() => confirm.mutate(section.id)}>
            Looks right
          </Button>
        )}
        <SubjectSelect
          label={`Subject for ${sectionName(section)}`}
          value={section.course_id ?? section.suggested_course_id ?? ''}
          courses={overview.courses}
          busy={busy}
          onChange={choose}
        />
      </div>
      <Expand section={section} label="Read the section" />
      {error && <Notice tone="danger">{error.message}</Notice>}
    </li>
  )
}

function Matches({ overview }: { overview: Overview }) {
  const { counts, sections } = overview
  const open = sections.filter((s) => s.status === 'suggested' || s.status === 'unmatched')
  const done = sections.filter((s) => s.status === 'auto' || s.status === 'confirmed')
  if (counts.sections === 0) return null
  return (
    <Panel
      title="Check the matches"
      note={`${counts.sections} sections: ${counts.linked} linked, ${counts.to_confirm} to confirm, ${counts.unmatched} without a subject.`}
    >
      <div className="py-2">
        {open.length === 0 ? (
          <p className="text-sm text-text-muted">Nothing is waiting for you.</p>
        ) : (
          <ul>
            {open.map((s) => (
              <Row key={s.id} section={s} overview={overview} />
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <details className="pt-2">
            <summary className="min-h-11 cursor-pointer py-2 text-sm text-text-muted">
              Linked sections ({done.length})
            </summary>
            <ul>
              {done.map((s) => (
                <Row key={s.id} section={s} overview={overview} />
              ))}
            </ul>
          </details>
        )}
      </div>
    </Panel>
  )
}

function Subjects({ overview }: { overview: Overview }) {
  const { courses, sections, counts } = overview
  if (counts.sections === 0) return null
  const semesters = [...new Set(courses.map((c) => c.semester))]
  return (
    <Panel
      title="Subjects and their syllabus"
      note={
        counts.courses_missing
          ? `${counts.courses_missing} of ${counts.courses} subjects have no syllabus.`
          : 'Every subject has a syllabus or one waiting to be confirmed.'
      }
      collapsible
    >
      <div className="space-y-3 py-2">
        {courses.length === 0 && (
          <p className="text-sm text-text-muted">
            Add your subjects on the B.Tech tab, then the sections can be matched to them.
          </p>
        )}
        {semesters.map((n) => (
          <div key={n}>
            <h3 className="pb-1 font-serif text-base font-medium">Semester {n}</h3>
            <ul>
              {courses
                .filter((c) => c.semester === n)
                .map((c) => (
                  <li key={c.id} className="space-y-1 border-b border-border py-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="min-w-0 flex-1 text-sm">{courseLabel(c)}</span>
                      {c.credits && <span className="text-xs text-text-muted">{c.credits} credits</span>}
                      {c.status === 'covered' && <Pill tone="success">Syllabus linked</Pill>}
                      {c.status === 'to_confirm' && <Pill tone="warning">To confirm</Pill>}
                      {c.status === 'missing' && <Pill tone="danger">No syllabus</Pill>}
                    </div>
                    {sections
                      .filter((s) => c.section_ids.includes(s.id))
                      .map((s) => (
                        <Expand key={s.id} section={s} />
                      ))}
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  )
}

function Areas({ overview }: { overview: Overview }) {
  if (overview.areas.length === 0 && overview.counts.courses === 0) return null
  return (
    <Panel
      title="Prerequisite areas"
      note="Suggested by keywords in your subject names and linked syllabus text. Each shows the subject it came from; check it against what a programme asks."
      collapsible
    >
      <div className="space-y-4 py-2">
        {overview.areas.length === 0 && (
          <p className="text-sm text-text-muted">No area was recognised in your subjects yet.</p>
        )}
        {overview.areas.map((area) => (
          <div key={area.key} className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h3 className="font-serif text-base font-medium">{area.label}</h3>
              <span className="text-xs text-text-muted">
                {area.credits ? `${area.credits} credits` : 'credits unknown'}
                {area.credits_missing > 0 && area.credits
                  ? `, ${area.credits_missing} subject${area.credits_missing === 1 ? '' : 's'} without credits`
                  : ''}
              </span>
            </div>
            <ul>
              {area.evidence.map((e) => (
                <li key={e.course_id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-border py-1.5 text-sm">
                  <span className="min-w-0 flex-1">
                    <strong className="font-medium">{courseLabel(e)}</strong>
                    <span className="block text-xs text-text-muted">
                      {e.rationale} {e.credits ? `${e.credits} credits.` : 'Credits missing.'}
                    </span>
                  </span>
                  <Pill tone={e.source === 'syllabus' && e.strength === 'strong' ? 'success' : 'neutral'}>
                    {e.source === 'syllabus' ? (e.strength === 'strong' ? 'Syllabus' : 'Mentioned') : 'Name only'}
                  </Pill>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Panel>
  )
}

export function SyllabusSection({ profile }: { profile: Profile }) {
  const syllabus = useSyllabus()
  if (syllabus.isPending) return <Loading label="Loading the syllabus" />
  if (syllabus.error) return <ErrorState error={syllabus.error} onRetry={() => void syllabus.refetch()} />
  return (
    <div className="space-y-5">
      <Files overview={syllabus.data} profile={profile} />
      <Matches overview={syllabus.data} />
      <Subjects overview={syllabus.data} />
      <Areas overview={syllabus.data} />
    </div>
  )
}
