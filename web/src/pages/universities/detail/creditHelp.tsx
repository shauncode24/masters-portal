// The "?" buttons of German credit matching and what they say. Words only; the server does the sums.
import { CircleHelp } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Sheet } from './Readiness'

/** A small round button that opens an explanation. */
export function Help({ title, label, children }: { title: string; label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [open])
  return (
    <>
      <button
        type="button"
        aria-label={`Help: ${title}`}
        title={title}
        onClick={() => setOpen(true)}
        className="inline-flex min-h-8 min-w-8 items-center justify-center gap-1.5 rounded-full text-[13px] font-medium text-accent"
      >
        <CircleHelp aria-hidden className="size-4" />
        {label}
      </button>
      {open && createPortal(
        <Sheet title={title} onClose={() => setOpen(false)}>
          <div className="space-y-4 text-[13px] leading-relaxed">{children}</div>
        </Sheet>,
        document.body,
      )}
    </>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-1">
      <h3 className="font-medium">{title}</h3>
      {children}
    </section>
  )
}

function Terms({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-border border-y border-border">
      {rows.map(([term, meaning]) => (
        <div key={term} className="py-1.5">
          <dt className="font-medium">{term}</dt>
          <dd className="text-text-muted">{meaning}</dd>
        </div>
      ))}
    </dl>
  )
}

export const conversionHelp = (
  <>
    <p>German universities count study in <b>ECTS</b> credits. Your college uses its own credits, so they are converted.</p>
    <Terms rows={[
      ['Method', 'Proportional is the usual one: your credits are scaled so the whole degree adds up to its ECTS total. Use contact hours or equal share only if a programme says it does.'],
      ['Credits needed to graduate', 'The total for your whole degree, from your college regulations. You enter this.'],
      ['Your degree in ECTS', 'Worked out for you: 30 for each semester, so 240 for 8. Type a figure only if a university states a different one.'],
      ['Honours or minor credits', 'Only matters if you earn more credits than you need. Leave it unless a university says otherwise.'],
    ]} />
    <p className="text-text-muted">The result is an estimate. A university may convert your credits its own way.</p>
  </>
)

export const courseHelp = (
  <>
    <p>Each course needs a <b>topic</b>, such as Databases. Programmes ask for ECTS by subject, and topics decide which subject a course counts towards.</p>
    <p>A grey topic is a suggestion and counts for nothing. Check it, then press <b>Confirm</b>. A blue topic is confirmed.</p>
    <Terms rows={[
      ['Kind', 'Theory, lab, project and so on. Thesis (including internships) and General (non-academic courses) never count towards a subject.'],
      ['Status', 'Completed, running or failed. A failed course counts as 0.'],
      ['Level', 'Some programmes do not count introductory courses.'],
      ['Official ECTS (optional)', 'Fill only if a document from your college states the ECTS of this course.'],
      ['Repeated % (optional)', 'How much of this course another one already taught. Filled from your syllabus when it can be.'],
      ['Units (optional)', 'The syllabus units and their hours. Use them when one course covers several topics.'],
    ]} />
  </>
)

export const matchHelp = (
  <>
    <p>Your courses are measured against what this programme asks for in each subject.</p>
    <Terms rows={[
      ['Looks sufficient', 'Every subject area is met.'],
      ['Sufficient if you pass', 'Met once your running courses are passed.'],
      ['Cannot tell yet', 'You are short, but some courses have no confirmed topic.'],
      ['Short, may be conditional', 'Short, but the university may admit you and ask you to make it up.'],
      ['Short / beyond the limit', 'Not enough for this programme as its rules stand.'],
    ]} />
    <p>Extra ECTS in one subject never fill a gap in another. This is an estimate, not an admission decision.</p>
  </>
)

export const rulesHelp = (
  <>
    <p>This is <b>what this university requires</b>, for example “24 ECTS in mathematics”. The app cannot know it, so you copy it from the programme’s examination or admission regulations on the university website.</p>
    <Part title="What to do">
      <ol className="list-decimal space-y-0.5 pl-5">
        <li>Add one area for each subject the regulations list.</li>
        <li>Give it the minimum ECTS and tick the topics that count.</li>
        <li>Press <b>Save rules</b>. Your match appears above.</li>
      </ol>
    </Part>
    <Terms rows={[
      ['Required module', 'When a specific course is demanded, give its ECTS and its main topics, one per line.'],
      ['Core', 'For programmes that reject you when too much is missing from the core subjects.'],
      ['Conditions allowed', 'Whether a gap here can be made up after admission.'],
      ['Takes surplus', 'Also counts ECTS that earlier areas did not need.'],
      ['More settings', 'Grade, conditional admission, points and the source. Leave empty what the regulations do not say.'],
    ]} />
  </>
)

/** Everything in one place. */
export function CreditGuide() {
  return (
    <Help title="How credit matching works" label="How this works">
      <p>German programmes often require a minimum number of ECTS in certain subjects. This shows whether you have them.</p>
      <Part title="Three steps">
        <ol className="list-decimal space-y-0.5 pl-5">
          <li><b>Your credits:</b> under My Profile, ECTS and topics, enter the credits needed to graduate.</li>
          <li><b>Your courses:</b> on the same page, confirm each course’s topic.</li>
          <li><b>The programme:</b> open it, choose Credit match and enter what it requires.</li>
        </ol>
      </Part>
      <Part title="Converting your credits">{conversionHelp}</Part>
      <Part title="Your courses">{courseHelp}</Part>
      <Part title="What a programme requires">{rulesHelp}</Part>
      <Part title="Your result">{matchHelp}</Part>
    </Help>
  )
}
