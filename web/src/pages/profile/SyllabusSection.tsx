// The syllabus: the files, a check of which section belongs to which subject, and each
// subject's syllabus text. Nothing is linked silently:
// a code match is shown for review and anything weaker waits for you.
import { ChevronDown, Pencil, ScanText } from 'lucide-react'
import { useState } from 'react'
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
import { Printed } from './SyllabusText'

const pages = (s: Pick<Section, 'page_start' | 'page_end'>) =>
  s.page_start === s.page_end ? `page ${s.page_start}` : `pages ${s.page_start}–${s.page_end}`

const sectionName = (s: Pick<Section, 'code' | 'title'>) =>
  [s.code, s.title].filter(Boolean).join(' · ') || 'Untitled section'

/** The original wording of one section, loaded when opened. */
export function SectionText({ id, open }: { id: string; open: boolean }) {
  const section = useSection(id, open)
  const [editing, setEditing] = useState(false)
  if (!open) return null
  if (section.isPending) return <Loading label="Loading the syllabus text" />
  if (section.error) return <ErrorState error={section.error} onRetry={() => void section.refetch()} />
  return (
    <div className="space-y-1 rounded-lg bg-surface-muted px-3 py-2.5">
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
        <SectionEditor section={section.data} onClose={() => setEditing(false)} />
      ) : section.data.blocks?.length ? (
        <div className="max-h-[32rem] space-y-3 overflow-auto">
          {section.data.blocks.map((block, index) => (
            <Printed key={index} block={block} />
          ))}
        </div>
      ) : (
        <pre className="max-h-80 overflow-auto whitespace-pre-wrap font-sans text-sm leading-relaxed">
          {section.data.body || 'This section has no text under its heading.'}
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
      className={`${rowControl} min-h-8! text-[13px]! sm:max-w-72`}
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
          className="inline-flex min-h-8 items-center gap-1.5 text-[13px] font-medium text-accent"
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
        <p className="text-[13px]">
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
  const remove = useRemoveSection()
  const name = courseLabel(course)
  return (
    <li className="space-y-1.5 border-b border-border py-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {sections.length ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex min-h-8 min-w-0 flex-1 items-center text-left text-sm"
          >
            {name}
          </button>
        ) : (
          <span className="flex min-h-8 min-w-0 flex-1 items-center text-sm">{name}</span>
        )}
        {course.credits && (
          <span className="text-xs text-text-muted">{course.credits} credits</span>
        )}
        {course.status === 'covered' && <Pill tone="success">Syllabus linked</Pill>}
        {course.status === 'to_confirm' && <Pill tone="warning">To confirm</Pill>}
        {course.status === 'missing' && <Pill tone="danger">No syllabus</Pill>}
        {course.status === 'missing' && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="min-h-8 text-[13px] font-medium text-accent"
          >
            {open ? 'Close' : 'Add syllabus'}
          </button>
        )}
        {sections.length ? (
          <button type="button" tabIndex={-1} aria-hidden onClick={() => setOpen(!open)} className="flex size-8 shrink-0 items-center justify-center text-accent">
            <ChevronDown className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        ) : (
          <span aria-hidden className="size-8 shrink-0" />
        )}
      </div>
      {course.status === 'missing' && open && <AddSyllabus course={course} spare={spare} />}
      {sections.map((s) => (
        <div key={s.id} className="space-y-1">
          <SectionText id={s.id} open={open} />
          {open && (
            <button
              type="button"
              disabled={remove.isPending}
              onClick={() =>
                window.confirm(`Remove "${sectionName(s)}" from your syllabus?`) && remove.mutate(s.id)
              }
              className="min-h-8 text-[13px] text-text-muted hover:text-danger"
            >
              Remove this syllabus
            </button>
          )}
        </div>
      ))}
      {remove.error && <Notice tone="danger">{remove.error.message}</Notice>}
    </li>
  )
}

function Subjects({ overview }: { overview: Overview }) {
  const { courses, sections, counts } = overview
  if (counts.sections === 0 && courses.length === 0) return null
  const spare = sections.filter((s) => s.status === 'unmatched')
  const semesters = [...new Set(courses.map((c) => c.semester))]
  return (
    <Panel
      title="Subjects and their syllabus"
      note={
        counts.courses_missing
          ? `${counts.courses_missing} of ${counts.courses} subjects have no syllabus.`
          : 'Every subject has a syllabus or one waiting to be confirmed.'
      }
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
                  <SubjectRow
                    key={c.id}
                    course={c}
                    sections={sections.filter((s) => c.section_ids.includes(s.id))}
                    spare={spare}
                  />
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
      <Files profile={profile} />
      <Matches overview={syllabus.data} />
      <Subjects overview={syllabus.data} />
    </div>
  )
}
