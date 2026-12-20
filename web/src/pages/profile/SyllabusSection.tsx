// The syllabus: the files, a check of which section belongs to which subject, and each
// subject's syllabus text. Nothing is linked silently:
// a code match is shown for review and anything weaker waits for you.
import { ChevronDown, ChevronRight, Pencil, ScanText, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Modal } from '../../components/Modal'
import { Documents } from '../../components/profile/Documents'
import { RemoveButton } from '../../components/form'
import { Pill } from '../../components/layout'
import { Panel, rowControl } from '../../components/rows'
import { Button, ErrorState, Loading, Notice } from '../../components/ui'
import type { Profile } from '../../lib/profile'
import {
  courseLabel,
  useConfirm,
  useLink,
  useRemoveSection,
  useSection,
  useSyllabus,
  type CourseRow,
  type Overview,
  type Section,
} from '../../lib/syllabus'
import { AddSyllabus } from './AddSyllabus'
import { SectionEditor } from './SectionEditor'
import { isHeadingLine, Printed } from './SyllabusText'

const pages = (s: Pick<Section, 'page_start' | 'page_end'>) =>
  s.page_start === s.page_end ? `page ${s.page_start}` : `pages ${s.page_start}–${s.page_end}`

const sectionName = (s: Pick<Section, 'code' | 'title'>) =>
  [s.code, s.title].filter(Boolean).join(' · ') || 'Untitled section'

/** The original wording of one section, loaded when opened. */
export function SectionText({
  id,
  open,
  full,
  onDirty,
}: {
  id: string
  open: boolean
  /** Shown at its whole height, where what surrounds it already scrolls. */
  full?: boolean
  onDirty?: (dirty: boolean) => void
}) {
  const section = useSection(id, open)
  const [editing, setEditing] = useState(false)
  if (!open) return null
  if (section.isPending) return <Loading label="Loading the syllabus text" />
  if (section.error) return <ErrorState error={section.error} onRetry={() => void section.refetch()} />
  return (
    <div className="space-y-1 rounded-lg bg-surface-muted px-3 py-3">
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 text-xs text-text-muted">
          {sectionName(section.data)} —{' '}
          {section.data.document_id
            ? `${pages(section.data)} of ${section.data.document_title}`
            : section.data.document_title}
          {section.data.edited && ', edited by you'}
        </p>
        {!editing && (
          <button
            type="button"
            aria-label={`Edit ${sectionName(section.data)}`}
            title="Edit"
            onClick={() => setEditing(true)}
            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-text-muted hover:text-accent"
          >
            <Pencil aria-hidden className="size-4" />
          </button>
        )}
      </div>
      {/* An API started before this view existed sends no blocks. */}
      {editing ? (
        <SectionEditor section={section.data} onClose={() => setEditing(false)} onDirty={onDirty} />
      ) : section.data.blocks?.length ? (
        <div className={`space-y-3 overflow-auto ${full ? '' : 'max-h-[32rem]'}`}>
          {section.data.blocks.map((block, index) => (
            <Printed key={index} block={block} />
          ))}
        </div>
      ) : (
        <pre className={`overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed ${full ? '' : 'max-h-80'}`}>
          {section.data.body
            ? section.data.body.split('\n').map((line, index) => (
                <span key={index} className={isHeadingLine(line) ? 'font-semibold' : ''}>
                  {line}
                  {'\n'}
                </span>
              ))
            : 'This section has no text under its heading.'}
        </pre>
      )}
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
      className={`${rowControl} min-h-8! text-compact! sm:max-w-72`}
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

function Files({ profile }: { profile: Profile }) {
  return (
    <Panel
      tone="accent"
      title="Upload your syllabus"
      note="It is split into sections and matched to your subjects."
      icon={<ScanText aria-hidden className="mt-1 size-5 shrink-0 text-accent" />}
    >
      <Documents profile={profile} slot="syllabus" title="Syllabus files" bare />
    </Panel>
  )
}

function Row({ section, overview }: { section: Section; overview: Overview }) {
  const link = useLink()
  const confirm = useConfirm()
  const remove = useRemoveSection()
  const [reading, setReading] = useState(false)
  const suggested = overview.courses.find((c) => c.id === section.suggested_course_id)
  const error = link.error ?? confirm.error ?? remove.error
  const busy = link.isPending || confirm.isPending || remove.isPending
  const choose = (courseId: string | null) => link.mutate({ id: section.id, courseId })

  return (
    <li className="space-y-1 border-b border-border py-1">
      {/* One line where there is room; it wraps on a phone. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 basis-56 text-sm font-medium">{sectionName(section)}</p>
        <span className="text-xs text-text-muted">{pages(section)}</span>
        <Pill tone="warning">Needs your confirmation</Pill>
        {section.status === 'suggested' && (
          <Button size="sm" busy={confirm.isPending} onClick={() => confirm.mutate(section.id)}>
            Yes, that subject
          </Button>
        )}
        <div className="w-56">
          <SubjectSelect
            label={`Subject for ${sectionName(section)}`}
            value={section.course_id ?? section.suggested_course_id ?? ''}
            courses={overview.courses}
            busy={busy}
            onChange={choose}
          />
        </div>
        <button
          type="button"
          aria-expanded={reading}
          onClick={() => setReading(!reading)}
          className="inline-flex min-h-8 items-center gap-2 text-compact font-medium text-accent"
        >
          <ChevronDown aria-hidden className={`size-4 transition-transform ${reading ? 'rotate-180' : ''}`} />
          Read the section
        </button>
        <RemoveButton
          label={`Delete ${sectionName(section)}`}
          onClick={() =>
            window.confirm(`Delete "${sectionName(section)}" from your syllabus?`) &&
            remove.mutate(section.id)
          }
        />
      </div>
      {section.status === 'suggested' && suggested && (
        <p className="text-compact">
          Looks like <strong className="font-medium">{courseLabel(suggested)}</strong> (semester{' '}
          {suggested.semester}
          {section.method === 'name' && section.score
            ? `, names ${Math.round(Number(section.score) * 100)}% alike`
            : ', same code but a different name'}
          ).
        </p>
      )}
      <SectionText id={section.id} open={reading} />
      {error && <Notice tone="danger">{error.message}</Notice>}
    </li>
  )
}

function Matches({ overview }: { overview: Overview }) {
  const waiting = overview.sections.filter((s) => s.status === 'suggested')
  if (waiting.length === 0) return null
  return (
    <Panel title="Check the matches" note={`${waiting.length} to confirm`}>
      <ul>
        {waiting.map((s) => (
          <Row key={s.id} section={s} overview={overview} />
        ))}
      </ul>
    </Panel>
  )
}

/** One subject on one line. Its name opens the syllabus text linked to it. */
function SubjectRow({
  course,
  sections,
  spare,
}: {
  course: CourseRow
  sections: Section[]
  /** Sections of the file that no subject has, offered when this one has none. */
  spare: Section[]
}) {
  const [open, setOpen] = useState(false)
  const name = courseLabel(course)
  return (
    <li className="border-b border-border">
      {/* The whole row opens it; the button is for keyboard and screen readers. */}
      <div
        onClick={() => setOpen(true)}
        className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-1 py-2 transition-colors hover:bg-surface-muted"
      >
        <button type="button" aria-haspopup="dialog" className="min-h-8 min-w-0 flex-1 text-left text-sm">
          {name}
        </button>
        {course.credits && <span className="text-xs text-text-muted">{course.credits} credits</span>}
        <CourseStatus course={course} />
        {course.status === 'missing' && (
          <button type="button" aria-haspopup="dialog" className="min-h-8 text-compact font-medium text-accent">
            Add syllabus
          </button>
        )}
        <ChevronRight aria-hidden className="size-4 shrink-0 text-text-muted" />
      </div>
      {open && <SubjectDialog course={course} sections={sections} spare={spare} onClose={() => setOpen(false)} />}
    </li>
  )
}

function CourseStatus({ course }: { course: CourseRow }) {
  if (course.status === 'covered') return <Pill tone="success">Syllabus linked</Pill>
  if (course.status === 'to_confirm') return <Pill tone="warning">To confirm</Pill>
  return <Pill tone="danger">No syllabus</Pill>
}

/** One subject's syllabus, or the ways to add it, in a dialog over the list. */
function SubjectDialog({
  course,
  sections,
  spare,
  onClose,
}: {
  course: CourseRow
  sections: Section[]
  spare: Section[]
  onClose: () => void
}) {
  const remove = useRemoveSection()
  const [dirty, setDirty] = useState(false)
  const name = courseLabel(course)
  return (
    <Modal label={name} dirty={dirty} onClose={onClose} className="sm:max-w-6xl!" outside>
      {(close) => (
        <div className="flex max-h-dvh flex-col sm:max-h-[90dvh]">
          <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-surface px-4 py-3 sm:px-5">
            <div className="min-w-0 flex-1">
              <h2 className="font-serif text-lg font-medium leading-snug">{name}</h2>
              <p className="text-xs text-text-muted">
                Semester {course.semester}
                {course.credits && ` · ${course.credits} credits`}
              </p>
            </div>
            <CourseStatus course={course} />
            <button
              type="button"
              aria-label="Close"
              title="Close"
              onClick={close}
              className="-mr-2 flex size-9 items-center justify-center rounded-lg text-text-muted hover:text-text"
            >
              <X aria-hidden className="size-4" />
            </button>
          </header>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            {course.status === 'missing' && <AddSyllabus course={course} spare={spare} onDirty={setDirty} />}
            {sections.map((s) => (
              <div key={s.id} className="space-y-2">
                <SectionText id={s.id} open full onDirty={setDirty} />
                <button
                  type="button"
                  disabled={remove.isPending}
                  onClick={() =>
                    window.confirm(`Remove "${sectionName(s)}" from your syllabus?`) && remove.mutate(s.id)
                  }
                  className="min-h-8 text-compact text-text-muted hover:text-danger"
                >
                  Remove this syllabus
                </button>
              </div>
            ))}
            {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
          </div>
        </div>
      )}
    </Modal>
  )
}

function Subjects({ overview }: { overview: Overview }) {
  const { courses, sections, counts } = overview
  // A semester's "Syllabus" link lands on its subjects, once they have loaded.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' })
  }, [hash])
  if (counts.sections === 0 && courses.length === 0) return null
  const spare = sections.filter((s) => s.status === 'unmatched')
  const semesters = [...new Set(courses.map((c) => c.semester))]
  return (
    <div className="space-y-5">
      <div className="space-y-0.5 border-t border-border pt-4">
        <h2 className="font-serif text-lg font-medium">Subjects and their syllabus</h2>
        <p className="text-compact text-text-muted">
          {courses.length === 0
            ? 'Add your subjects on the B.Tech tab, then the sections can be matched to them.'
            : counts.courses_missing
              ? `${counts.courses_missing} of ${counts.courses} subjects have no syllabus.`
              : 'Every subject has a syllabus or one waiting to be confirmed.'}
        </p>
      </div>
      {semesters.map((n) => {
        const own = courses.filter((c) => c.semester === n)
        const missing = own.filter((c) => c.status === 'missing').length
        return (
          <div key={n} id={`semester-${n}`} className="scroll-mt-28">
            <Panel
              title={`Semester ${n}`}
              note={`${own.length} ${own.length === 1 ? 'subject' : 'subjects'}`}
              action={
                missing ? (
                  <Pill tone="danger">{missing} without a syllabus</Pill>
                ) : own.some((c) => c.status === 'to_confirm') ? (
                  <Pill tone="warning">To confirm</Pill>
                ) : (
                  <Pill tone="success">All covered</Pill>
                )
              }
            >
              <ul className="[&>li:last-child]:border-b-0">
                {own.map((c) => (
                  <SubjectRow
                    key={c.id}
                    course={c}
                    sections={sections.filter((s) => c.section_ids.includes(s.id))}
                    spare={spare}
                  />
                ))}
              </ul>
            </Panel>
          </div>
        )
      })}
    </div>
  )
}

export function SyllabusSection({ profile }: { profile: Profile }) {
  const syllabus = useSyllabus()
  if (syllabus.isPending) return <Loading label="Loading the syllabus" />
  if (syllabus.error) return <ErrorState error={syllabus.error} onRetry={() => void syllabus.refetch()} />
  return (
    <div className="space-y-5">
      <Files profile={profile} />
      <Matches overview={syllabus.data} />
      <Subjects overview={syllabus.data} />
    </div>
  )
}
