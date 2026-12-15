/** Which section an upload belongs to. */
export function sectionOf(slot: string) {
  const kind = slot.split(':')[0]
  const other: Record<string, string> = {
    semester: 'bachelor',
    test: 'tests',
    sop: 'letters',
    lor: 'letters',
    passport: 'personal',
  }
  return other[kind] ?? kind
}
