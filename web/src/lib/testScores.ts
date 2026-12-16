// What each admission test is made of, and how its overall score follows from the parts.
// Used by the setup wizard to fill the overall score as the parts are typed.

export interface TestKind {
  /** The name stored on the test. */
  name: string
  label: string
  /** Names of the parts, as the extraction templates and profile tabs use them. */
  sections: string[]
  /** Smallest and largest value a part can have, for the hint and the input. */
  range?: [number, number]
  step?: number
  /** The overall score from the parts, or '' while a needed part is missing. */
  overall?: (scores: Record<string, number | null>) => string
  hint?: string
}

const all = (names: string[], scores: Record<string, number | null>) =>
  names.every((n) => scores[n] !== null && scores[n] !== undefined)
const total = (names: string[], scores: Record<string, number | null>) =>
  names.reduce((sum, n) => sum + (scores[n] ?? 0), 0)

/** IELTS: the mean of the four bands, rounded to the nearest half band (.25 up to .5, .75 up to 1). */
export function ieltsOverall(sum: number): string {
  // sum of four half-band scores is a multiple of 0.5, so work in halves to avoid float noise.
  const halves = Math.round(sum * 2)
  const rounded = Math.floor(halves / 4 + 0.5) / 2
  return rounded.toFixed(1)
}

const IELTS = ['Listening', 'Reading', 'Writing', 'Speaking']
const TOEFL = ['Reading', 'Listening', 'Speaking', 'Writing']
const PTE = ['Listening', 'Reading', 'Speaking', 'Writing']

export const TEST_KINDS: TestKind[] = [
  {
    name: 'IELTS',
    label: 'IELTS',
    sections: IELTS,
    range: [0, 9],
    step: 0.5,
    hint: 'Bands 0 to 9. The overall band is the mean, rounded to the nearest half band.',
    overall: (s) => (all(IELTS, s) ? ieltsOverall(total(IELTS, s)) : ''),
  },
  {
    name: 'TOEFL',
    label: 'TOEFL iBT',
    sections: TOEFL,
    range: [0, 30],
    step: 1,
    hint: 'Each section 0 to 30; the total is out of 120.',
    overall: (s) => (all(TOEFL, s) ? String(total(TOEFL, s)) : ''),
  },
  {
    name: 'GRE',
    label: 'GRE General',
    sections: ['Verbal', 'Quantitative', 'Analytical writing'],
    range: [0, 170],
    step: 1,
    hint: 'Verbal and Quantitative 130 to 170 (their sum is the overall score); Analytical writing 0 to 6.',
    overall: (s) => (all(['Verbal', 'Quantitative'], s) ? String(total(['Verbal', 'Quantitative'], s)) : ''),
  },
  {
    name: 'DMAT',
    label: 'DMAT',
    sections: ['Core Module', 'Subject Module'],
    range: [0, 200],
    step: 1,
    hint: 'Each module is out of 200; the total is their sum.',
    overall: (s) => (all(['Core Module', 'Subject Module'], s) ? String(total(['Core Module', 'Subject Module'], s)) : ''),
  },
  {
    name: 'PTE',
    label: 'PTE Academic',
    sections: PTE,
    range: [10, 90],
    step: 1,
    hint: 'Each skill 10 to 90; the overall score is the mean, rounded.',
    overall: (s) => (all(PTE, s) ? String(Math.round(total(PTE, s) / 4)) : ''),
  },
  { name: 'Duolingo', label: 'Duolingo English Test', sections: [], range: [10, 160], step: 5 },
  { name: '', label: 'Other', sections: [] },
]

/** DMAT is a German-side test: in US mode it is not offered anywhere. */
export const testOptionsFor = (country: 'us' | 'de') =>
  TEST_KINDS.filter((k) => country === 'de' || k.name !== 'DMAT').map((k) => ({ value: k.label, label: k.label }))

export const kindOf = (name: string): TestKind =>
  TEST_KINDS.find((k) => k.name && k.name.toLowerCase() === name.trim().toLowerCase()) ??
  TEST_KINDS[TEST_KINDS.length - 1]

/** Whether the overall score follows from the parts, or is typed by hand. */
export const isCalculated = (kind: TestKind) => Boolean(kind.overall)

export function calculateOverall(kind: TestKind, parts: { name: string; score: string }[]): string {
  if (!kind.overall) return ''
  const scores: Record<string, number | null> = {}
  for (const part of parts) {
    const n = part.score.trim() === '' ? null : Number(part.score)
    scores[part.name] = n !== null && Number.isFinite(n) ? n : null
  }
  return kind.overall(scores)
}
