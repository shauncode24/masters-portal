// The syllabus: the files, a check of which section belongs to which subject, and each
// subject's syllabus text. Nothing is linked silently:
// a code match is shown for review and anything weaker waits for you.
import { ChevronDown, ScanText } from 'lucide-react'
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
  type Block,
  type CourseRow,
  type Overview,
  type Section,
} from '../../lib/syllabus'

const pages = (s: Pick<Section, 'page_start' | 'page_end'>) =>
  s.page_start === s.page_end ? `page ${s.page_start}` : `pages ${s.page_start}–${s.page_end}`

const sectionName = (s: Pick<Section, 'code' | 'title'>) =>
  [s.code, s.title].filter(Boolean).join(' · ') || 'Untitled section'

/** A table or some paragraphs of the syllabus, laid out as printed. */
function Printed({ block }: { block: Block }) {
  if (block.kind === 'table') {
    return (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse bg-surface text-left text-[13px]">
          <tbody>
            {(block.rows ?? []).map((row, r) => (
              <tr key={r} className={r === 0 ? 'bg-accent/10 font-medium' : ''}>
                {row.map((cell, c) => (
                  <td key={c} colSpan={cell.span} className="border border-border px-2 py-1 align-top">
                    {cell.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  return (
    <div className="space-y-1 text-sm leading-relaxed">
      {block.heading && <h4 className="font-serif text-base font-medium">{block.heading}</h4>}
      {(block.lines ?? []).map((line, i) => (
        <p key={i}>{line}</p>
      ))}
    </div>
  )
}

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
      {/* An API started before this view existed sends no blocks. */}
      {section.data.blocks?.length ? (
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
  const small = 'min-h-8! px-3 text-[13px]'

  return (
    <li className="space-y-1 border-b border-border py-1">
      {/* One line where there is room; it wraps on a phone. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="min-w-0 flex-1 basis-56 text-sm font-medium">{sectionName(section)}</p>
        <span className="text-xs text-text-muted">{pages(section)}</span>
        {section.status === 'suggested' && <Pill tone="warning">Needs your confirmation</Pill>}
        {section.status === 'auto' && <Pill tone="accent">Same course code</Pill>}
        {section.status === 'confirmed' && <Pill tone="success">Confirmed</Pill>}
        {section.status === 'suggested' && (
          <Button className={small} busy={confirm.isPending} onClick={() => confirm.mutate(section.id)}>
            Yes, that subject
          </Button>
        )}
        {section.status === 'auto' && (
          <Button variant="secondary" className={small} busy={confirm.isPending} onClick={() => confirm.mutate(section.id)}>
            Looks right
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
  const { counts, sections } = overview
  const open = sections.filter((s) => s.status === 'suggested' || s.status === 'unmatched')
  const done = sections.filter((s) => s.status === 'auto' || s.status === 'confirmed')
  if (counts.sections === 0) return null
  return (
    <Panel
      title="Check the matches"
      note={[
        `${counts.linked} of ${counts.sections} sections linked`,
        counts.to_confirm && `${counts.to_confirm} to confirm`,
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <div>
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

/** One subject on one line. Its name opens the syllabus text linked to it. */
function SubjectRow({ course, sections }: { course: CourseRow; sections: Section[] }) {
  const [open, setOpen] = useState(false)
  const name = courseLabel(course)
  return (
    <li className="space-y-1.5 border-b border-border py-1.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {sections.length ? (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="flex min-h-8 min-w-0 flex-1 items-center gap-1.5 text-left text-sm"
          >
            <ChevronDown
              aria-hidden
              className={`size-4 shrink-0 text-accent transition-transform ${open ? 'rotate-180' : ''}`}
            />
            {name}
          </button>
        ) : (
          // Lines up with the names that have a chevron.
          <span className="flex min-h-8 min-w-0 flex-1 items-center pl-5.5 text-sm">{name}</span>
        )}
        {course.credits && (
          <span className="text-xs text-text-muted">{course.credits} credits</span>
        )}
        {course.status === 'covered' && <Pill tone="success">Syllabus linked</Pill>}
        {course.status === 'to_confirm' && <Pill tone="warning">To confirm</Pill>}
        {course.status === 'missing' && <Pill tone="danger">No syllabus</Pill>}
      </div>
      {sections.map((s) => (
        <SectionText key={s.id} id={s.id} open={open} />
      ))}
    </li>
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
