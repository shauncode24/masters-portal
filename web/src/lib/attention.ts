// What the dashboard and the sidebar tell the user to look at, worked out from the profile.
import type { Profile } from './profile'

export interface Attention {
  key: string
  kind: 'warning' | 'upload' | 'clock' | 'setup'
  title: string
  detail: string
  to: string
  action: string
}

/** Records with a value read from a document that is not confirmed yet, or fails a check. */
export function reviewCount(profile: Profile | undefined) {
  if (!profile) return 0
  const records = new Set<string>()
  for (const p of profile.provenance) {
    if ((p.source === 'extracted' && !p.confirmed) || !p.valid) {
      records.add(`${p.record_type}:${p.record_id}`)
    }
  }
  return records.size
}

/** Profile sections holding a value that was read and not confirmed, or one that fails a check. */
export function sectionsToCheck(profile: Profile) {
  const sections = new Set<string>()
  const schools = new Map<string, string>()
  for (const e of profile.educations) {
    schools.set(e.id, e.level)
    for (const subject of e.subjects) schools.set(subject.id, e.level)
    if (e.percentage?.flags.length) sections.add(e.level)
  }
  for (const p of profile.provenance) {
    if (!((p.source === 'extracted' && !p.confirmed) || !p.valid)) continue
    const type: string = p.record_type
    if (type === 'education' || type === 'subject') {
      const level = schools.get(p.record_id)
      if (level) sections.add(level)
    } else if (type === 'semester' || type === 'course') sections.add('bachelor')
    else sections.add(type === 'test' ? 'tests' : type)
  }
  if (profile.cgpa.flags.length || profile.semesters.some((s) => s.gpa.flags.length)) sections.add('bachelor')
  return sections
}

/** The document to put beside a section under review: where a value to check was read from. */
export function toReview(profile: Profile, section: string): { documentId: string; page: number } | null {
  const only = (type: string) => type === section || (type === 'test' && section === 'tests')
  const schools = new Map<string, string>()
  for (const e of profile.educations) {
    schools.set(e.id, e.level)
    for (const subject of e.subjects) schools.set(subject.id, e.level)
  }
  for (const p of profile.provenance) {
    if (!p.document_id || !((p.source === 'extracted' && !p.confirmed) || !p.valid)) continue
    const type: string = p.record_type
    const mine =
      type === 'education' || type === 'subject'
        ? schools.get(p.record_id) === section
        : type === 'semester' || type === 'course'
          ? section === 'bachelor'
          : only(type)
    if (mine) return { documentId: p.document_id, page: p.page ?? 1 }
  }
  // A figure that fails a check has no single source: the section's own file, if it has one.
  const file = profile.documents.find((d) => !d.superseded && d.slot === section)
  return file ? { documentId: file.id, page: 1 } : null
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function attention(profile: Profile, resumeStep?: string | null): Attention[] {
  const label = (key: string) => profile.sections.find((s) => s.key === key)?.label ?? key
  const items: Attention[] = []

  for (const education of profile.educations) {
    for (const flag of education.percentage?.flags ?? []) {
      items.push({
        key: `${education.id}-${flag.code}`,
        kind: 'warning',
        title: `${label(education.level)}: check the percentage`,
        detail: flag.message,
        to: `/profile/${education.level}`,
        action: 'Review',
      })
    }
  }
  for (const semester of profile.semesters) {
    for (const flag of semester.gpa.flags) {
      items.push({
        key: `semester-${semester.number}-${flag.code}`,
        kind: 'warning',
        title: `Semester ${semester.number}: check the average`,
        detail: flag.message,
        to: '/profile/bachelor',
        action: 'Review',
      })
    }
  }
  for (const flag of profile.cgpa.flags) {
    items.push({
      key: `cgpa-${flag.code}`,
      kind: 'warning',
      title: 'CGPA needs a look',
      detail: flag.message,
      to: '/profile/bachelor',
      action: 'Review',
    })
  }

  const toConfirm = reviewCount(profile)
  if (toConfirm) {
    items.push({
      key: 'confirm',
      kind: 'warning',
      title: `${plural(toConfirm, 'record')} to confirm`,
      detail: 'Values read from your documents. Check them against the pages.',
      to: '/profile/uploads',
      action: 'Open uploads',
    })
  }

  // An expired score only matters while no newer score of the same test is in use.
  const current = new Set(profile.tests.filter((t) => !t.expired && t.use_score).map((t) => t.name))
  for (const test of profile.tests.filter((t) => t.expired && !current.has(t.name))) {
    items.push({
      key: `expired-${test.id}`,
      kind: 'clock',
      title: `${test.name} has expired`,
      detail: 'Universities may ask for a newer score.',
      to: '/profile/tests',
      action: 'Open tests',
    })
  }

  const missing = profile.uploads.filter((u) => !u.uploaded)
  if (missing.length) {
    const names = missing.slice(0, 3).map((u) => u.label)
    items.push({
      key: 'missing',
      kind: 'upload',
      title: `${plural(missing.length, 'document')} missing`,
      detail: names.join(', ') + (missing.length > 3 ? ' and more.' : '.'),
      to: '/profile/uploads',
      action: 'See list',
    })
  }

  const unfinished = profile.sections.filter((s) => s.status !== 'complete')
  const step = resumeStep ?? unfinished[0]?.key
  if (unfinished.length && step) {
    items.push({
      key: 'setup',
      kind: 'setup',
      title: `${plural(unfinished.length, 'section')} not finished`,
      detail: 'Guided setup picks up where you left off.',
      to: `/onboarding/${step}`,
      action: 'Continue',
    })
  }
  return items
}

export interface Upcoming {
  key: string
  date: Date
  title: string
  meta: string
}

/** Dates already in the profile. University deadlines and tasks join them when those phases exist. */
export function upcoming(profile: Profile, today = new Date()): Upcoming[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const day = (iso: string | null | undefined) => {
    if (!iso) return null
    const [y, m, d] = iso.split('-').map(Number)
    const date = new Date(y, m - 1, d)
    return Number.isNaN(date.getTime()) || date < start ? null : date
  }
  const items: Upcoming[] = []
  const add = (key: string, iso: string | null | undefined, title: string, meta: string) => {
    const date = day(iso)
    if (date) items.push({ key, date, title, meta })
  }
  for (const test of profile.tests) {
    add(`${test.id}-date`, test.test_date, `${test.name} test`, 'Test date')
    add(`${test.id}-expiry`, test.expiry_date, `${test.name} score expires`, 'Test validity')
  }
  add('passport', profile.personal.passport_expiry_date, 'Passport expires', 'Renew before you apply')
  return items.sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, 6)
}
