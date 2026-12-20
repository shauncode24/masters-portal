// The full "How this works" guide of German credit matching. Words only; the server does the sums.
import { BookOpenCheck, Calculator, CircleHelp, GraduationCap, Layers, Pencil, Scale, ShieldQuestion, Target, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Pill } from '../../../components/layout'
import { OUTCOMES } from './CreditStatus'
import { Equation, FormulaBox, Fraction } from './formula'
import type { Match } from '../../../lib/credits'

function Table({ head, rows }: { head: [string, string]; rows: [ReactNode, ReactNode][] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full text-left">
        <thead className="bg-surface-muted text-xs text-text-muted">
          <tr>{head.map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(([a, b], i) => (
            <tr key={i} className="border-t border-border align-top">
              <th scope="row" className="w-2/5 px-3 py-2 font-medium sm:w-1/3">{a}</th>
              <td className="px-3 py-2 text-text-muted">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const Sub = ({ children }: { children: ReactNode }) => <h4 className="pt-1 text-sm font-semibold">{children}</h4>

/** A boxed remark: something worth not missing. */
const Note = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="rounded-lg border-l-4 border-accent bg-surface-muted px-4 py-3">
    <p className="font-medium">{title}</p>
    <div className="text-text-muted">{children}</div>
  </div>
)

const Optional = ({ name }: { name: string }) => (
  <span className="flex flex-wrap items-center gap-2">{name} <Pill>optional</Pill></span>
)

function Steps({ items }: { items: { title: string; where: string; text: string }[] }) {
  return (
    <ol className="grid gap-3 md:grid-cols-3">
      {items.map((s, i) => (
        <li key={s.title} className="space-y-2 rounded-lg border border-border p-4">
          <span aria-hidden className="flex size-7 items-center justify-center rounded-full bg-accent/12 text-sm font-semibold text-accent">{i + 1}</span>
          <p className="font-semibold">{s.title}</p>
          <p className="text-xs text-accent">{s.where}</p>
          <p className="text-text-muted">{s.text}</p>
        </li>
      ))}
    </ol>
  )
}

export const MEANINGS: [Match['outcome'], string, string][] = [
  ['sufficient', 'Every subject area is met.', 'Check deadlines and documents.'],
  ['sufficient_if_passed', 'Met only once your running courses are passed.', 'Pass them; check the programme accepts an application before then.'],
  ['cannot_tell', 'You are short so far, but some courses have no confirmed topic.', 'Confirm the remaining courses.'],
  ['may_be_conditional', 'Short, but the university may admit you and ask you to make it up.', 'Read the conditions, or ask the admissions office.'],
  ['short', 'Not enough, and no way to make it up is known.', 'Check the rules you typed; consider extra courses or another programme.'],
  ['short_beyond_limit', 'More is missing than the programme allows.', 'This programme is unlikely as things stand.'],
  ['no_rules', 'Nothing has been entered for this programme.', 'Add what it requires.'],
]

const SECTIONS: { id: string; title: string; icon: typeof Target; lead: string; body: ReactNode }[] = [
  {
    id: 'idea', title: 'The idea', icon: GraduationCap, lead: 'What this is for, and what it cannot tell you.',
    body: (
      <>
        <p>Many German Master’s programmes admit you only if your Bachelor’s contains a minimum amount of certain subjects, for example <b>24 ECTS in mathematics</b> and <b>12 ECTS in theoretical computer science</b>. ECTS is the European unit of study; one full semester is 30.</p>
        <p>The app converts your college credits into ECTS, sorts your courses by subject and compares the totals with what each programme asks for.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Note title="It does">Show which subjects you meet, which you are short in, by how much, and which courses counted.</Note>
          <Note title="It does not">Decide admission. The university’s committee reads your transcript and course descriptions and may count differently.</Note>
        </div>
      </>
    ),
  },
  {
    id: 'steps', title: 'Three steps', icon: BookOpenCheck, lead: 'Steps 1 and 2 are done once. Step 3 is done for every programme.',
    body: (
      <>
        <Steps items={[
          { title: 'Your credits', where: 'My Profile → ECTS and topics', text: 'Enter the credits needed to graduate and press Save.' },
          { title: 'Your courses', where: 'The same page', text: 'Check the topic of every course and press Confirm.' },
          { title: 'The programme', where: 'Universities → a programme → Credit match', text: 'Type what it requires and press Save rules.' },
        ]} />
        <Note title="Before you start">Your semester courses must be on the B.Tech tab of your profile, with their credits and grades. Upload the syllabus too if you have it: it gives better topic suggestions.</Note>
      </>
    ),
  },
  {
    id: 'credits', title: 'Converting credits', icon: Calculator, lead: 'How your college credits become ECTS.',
    body: (
      <>
        <FormulaBox title="The usual formula">
          <Equation name="Course ECTS">
            <span>course credits</span>
            <span>×</span>
            <Fraction top="degree ECTS" bottom="credits needed to graduate" />
          </Equation>
        </FormulaBox>
        <FormulaBox title="Worked example" note="A 4-credit course, in a degree of 160 credits over 8 semesters.">
          <Equation name="Course ECTS">
            <span>4</span>
            <span>×</span>
            <Fraction top="240" bottom="160" />
            <span>=</span>
            <b className="text-accent">6 ECTS</b>
          </Equation>
        </FormulaBox>
        <FormulaBox title="Your degree in ECTS">
          <Equation name="Degree ECTS"><span>semesters × 30</span></Equation>
        </FormulaBox>
        <Sub>The fields</Sub>
        <Table head={['Field', 'What to put']} rows={[
          ['Credits needed to graduate', 'The total for your whole degree, from your college regulations or syllabus scheme. This is the one figure you must find yourself.'],
          [<Optional name="Degree in ECTS" />, 'Leave empty. It is 30 for each semester of your degree: 240 for 8, 180 for 6.'],
          ['Extra credits (honours, minor)', 'Matters only if you earn more credits than you need to graduate.'],
        ]} />
        <Sub>The three methods</Sub>
        <p className="text-text-muted">Use <b className="text-text">Proportional to credits</b> (the formula above) unless one of these applies.</p>
        <FormulaBox title="Weekly contact hours" note="Only if a programme counts teaching hours.">
          <Equation name="Course ECTS">
            <Fraction top="weekly hours × weeks × self-study multiplier" bottom="hours in 1 ECTS" />
          </Equation>
        </FormulaBox>
        <FormulaBox title="Equal share per course" note="If your courses carry no useful credits.">
          <Equation name="Course ECTS">
            <Fraction top="degree ECTS" bottom="number of graded courses" />
          </Equation>
        </FormulaBox>
      </>
    ),
  },
  {
    id: 'courses', title: 'Your courses', icon: Target, lead: 'A course counts towards a subject only through its topic.',
    body: (
      <>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 rounded-lg border border-border p-3">
            <Pill>Databases</Pill>
            <p className="font-medium">A suggestion</p>
            <p className="text-text-muted">Guessed from the course name or syllabus. It counts for nothing until you press Confirm.</p>
          </div>
          <div className="space-y-2 rounded-lg border border-border p-3">
            <Pill tone="accent">Databases</Pill>
            <p className="font-medium">Confirmed</p>
            <p className="text-text-muted">You agreed. It now counts for every programme that accepts this topic.</p>
          </div>
        </div>
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-text-muted">
          <span className="inline-flex items-center gap-2"><Pencil aria-hidden className="size-4 text-accent" /> change the topics, or split a course between several</span>
          <span className="inline-flex items-center gap-2"><Layers aria-hidden className="size-4 text-accent" /> enter syllabus units and their hours</span>
        </p>
        <Sub>The columns</Sub>
        <Table head={['Column', 'Meaning']} rows={[
          ['Kind', 'Theory, lab, project, thesis (including internships) or general. Thesis and general courses never count towards a subject.'],
          ['Status', 'Completed, running or failed. A failed course counts as 0.'],
          ['Level', 'Standard or introductory. Some programmes do not count introductory courses.'],
          [<Optional name="Official ECTS" />, 'Only if a document from your college states this course’s ECTS. It replaces the calculated figure.'],
          [<Optional name="Repeated %" />, 'How much of this course another one already taught. Filled from the syllabus when possible.'],
        ]} />
      </>
    ),
  },
  {
    id: 'requires', title: 'What a programme requires', icon: Scale, lead: 'The app cannot know this. You copy it from the university.',
    body: (
      <>
        <Note title="Where to find it">On the programme’s website look for the admission or examination regulations (Prüfungsordnung), the aptitude assessment (Eignungsverfahren) or the module handbook (Modulhandbuch). Save the link and the date in More settings.</Note>
        <Sub>For each subject</Sub>
        <Table head={['Field', 'What to put']} rows={[
          ['Subject area', 'The name the regulations use, such as Mathematics.'],
          ['Minimum ECTS', 'How much of it they ask for.'],
          ['Counts (topics)', 'Every topic that belongs to this subject. Without topics, nothing counts.'],
          [<Optional name="Required module" />, 'A specific course they demand: its ECTS and its main topics, one per line. Writing transaction* also matches “transactions”.'],
          [<Optional name="Core subject" />, 'For programmes that reject you when too much is missing from core subjects.'],
          [<Optional name="Conditions allowed" />, 'Whether a gap here can be made up after admission.'],
          [<Optional name="Takes surplus" />, 'This area also counts ECTS that earlier areas did not need.'],
        ]} />
        <Sub>More settings (all optional)</Sub>
        <Table head={['Group', 'What it covers']} rows={[
          ['Counting', 'A different degree total or method, how the German grade is rounded, the share of a module’s topics needed, and how repeated content is treated.'],
          ['Shortfalls', 'Whether conditional admission exists, and up to how many ECTS.'],
          ['Points', 'Only for programmes that score applicants: points per subject and for your grade, and the scores needed.'],
          ['Source', 'The link to the regulations, when you checked it, and your notes.'],
        ]} />
        <p className="text-text-muted">Similar programmes? Use <b className="text-text">Start from another programme’s rules</b>, change what differs, then press Save rules.</p>
      </>
    ),
  },
  {
    id: 'result', title: 'Reading your result', icon: ShieldQuestion, lead: 'On the Credit match tab, the university card and the programme summary.',
    body: (
      <>
        <div className="divide-y divide-border rounded-lg border border-border">
          {MEANINGS.map(([key, meaning, next]) => (
            <div key={key} className="grid gap-1 px-3 py-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
              <div><Pill tone={OUTCOMES[key][1]}>{OUTCOMES[key][0]}</Pill></div>
              <div>
                <p>{meaning}</p>
                <p className="text-xs text-text-muted">Next: {next}</p>
              </div>
            </div>
          ))}
        </div>
        <p>Each subject shows what you have, what is missing and the courses behind the figure. <b>Spreadsheet</b> and <b>Print or PDF</b> give a course-by-course list to use when filling in application forms.</p>
      </>
    ),
  },
  {
    id: 'counting', title: 'How it counts', icon: Calculator, lead: 'The rules behind the numbers.',
    body: (
      <>
        <Table head={['Rule', 'In practice']} rows={[
          ['No compensation', 'Extra ECTS in one subject never fill a gap in another.'],
          ['One topic, several areas', 'The first area gets it, unless a later one takes the surplus.'],
          ['Required modules', 'Met only if enough of its topics are found and the courses carry enough ECTS (50% by default).'],
          ['Repeated content', 'Flagged when a course repeats 20% or more of an earlier one. It is reduced only if the programme’s settings say to count it once.'],
        ]} />
        <FormulaBox title="German grade (modified Bavarian formula)" note="1.0 is the best grade, 4.0 the lowest pass.">
          <Equation name="German grade">
            <span>1 + 3 ×</span>
            <Fraction top="best grade − your grade" bottom="best grade − lowest pass" />
          </Equation>
        </FormulaBox>
        <FormulaBox title="Worked example" note="A CGPA of 8.5 on a scale whose best is 10 and lowest pass is 4.">
          <Equation name="German grade">
            <span>1 + 3 ×</span>
            <Fraction top="10 − 8.5" bottom="10 − 4" />
            <span>=</span>
            <b className="text-accent">1.75</b>
          </Equation>
        </FormulaBox>
      </>
    ),
  },
  {
    id: 'problems', title: 'If something looks wrong', icon: CircleHelp, lead: 'The usual causes, in the order worth checking.',
    body: (
      <Table head={['You see', 'Check']} rows={[
        ['A course is not counted', 'Is its topic confirmed (blue)? Does the subject area tick that topic? Did an earlier area take it?'],
        ['No ECTS next to a course', 'Enter the credits needed to graduate, or the course has no credits in your profile.'],
        ['No German grade', 'Your CGPA, grading scale and lowest passing grade are all needed. A semester with ungraded courses leaves no CGPA.'],
        ['All figures too high or low', 'The credits needed to graduate, and the method on your page or in the programme’s settings.'],
        ['A suggested topic is wrong', 'Press the pencil and pick the right one. Nothing counts without your confirmation.'],
      ]} />
    ),
  },
]

function Guide({ onClose }: { onClose: () => void }) {
  const body = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(SECTIONS[0].id)
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const scroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', close)
    body.current?.focus()
    return () => {
      document.body.style.overflow = scroll
      document.removeEventListener('keydown', close)
    }
  }, [onClose])
  const part = (id: string) => body.current?.querySelector<HTMLElement>(`[data-part="${id}"]`)
  const follow = () => {
    const box = body.current
    if (!box) return
    const top = box.getBoundingClientRect().top
    const passed = SECTIONS.filter((s) => (part(s.id)?.getBoundingClientRect().top ?? 0) - top <= 80)
    const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 4
    setActive((atEnd ? SECTIONS.at(-1) : passed.at(-1) ?? SECTIONS[0])!.id)
  }
  return (
    <div role="dialog" aria-modal="true" aria-label="How credit matching works" onClick={onClose} className="fixed inset-0 z-50 flex items-center justify-center bg-text/40 sm:p-6">
      <div onClick={(e) => e.stopPropagation()} className="flex h-dvh w-full max-w-5xl flex-col overflow-hidden bg-surface sm:h-[88dvh] sm:rounded-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="font-serif text-lg font-medium">How credit matching works</h2>
            <p className="text-compact text-text-muted">Check whether your Bachelor’s covers what a German Master’s asks for.</p>
          </div>
          <button type="button" aria-label="Close" title="Close" onClick={onClose} className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-text-muted hover:text-text">
            <X aria-hidden className="size-5" />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav aria-label="Guide sections" className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-surface-muted p-2 md:w-60 md:flex-col md:overflow-y-auto md:border-r md:border-b-0 md:p-3">
            {SECTIONS.map(({ id, title, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={active === id}
                onClick={() => part(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className={`flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-left text-compact whitespace-nowrap md:whitespace-normal ${
                  active === id ? 'bg-surface font-semibold text-text shadow-card' : 'text-text-muted hover:text-text'
                }`}
              >
                <Icon aria-hidden className="size-4 shrink-0" />
                {title}
              </button>
            ))}
          </nav>
          <div ref={body} tabIndex={-1} onScroll={follow} className="min-w-0 flex-1 overflow-y-auto px-5 text-compact leading-relaxed outline-none sm:px-7">
            {SECTIONS.map(({ id, title, lead, body: content }) => (
              <section key={id} data-part={id} className="space-y-3 border-b border-border py-6 last:border-b-0">
                <div>
                  <h3 className="font-serif text-base font-medium">{title}</h3>
                  <p className="text-text-muted">{lead}</p>
                </div>
                {content}
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/** The button that opens the whole guide. */
export function CreditGuide() {
  const [open, setOpen] = useState(false)
  const [close] = useState(() => () => setOpen(false))
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-8 items-center gap-2 text-compact font-medium text-accent">
        <CircleHelp aria-hidden className="size-4" /> How this works
      </button>
      {open && createPortal(<Guide onClose={close} />, document.body)}
    </>
  )
}
