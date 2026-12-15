import type { Country } from './api'

export const COUNTRIES: { code: Country; name: string }[] = [
  { code: 'us', name: 'US' },
  { code: 'de', name: 'Germany' },
]

export const countryName = (code: Country) => COUNTRIES.find((c) => c.code === code)!.name

export const TERMS = ['spring', 'summer', 'fall', 'winter'] as const

export const termName = (term: (typeof TERMS)[number]) => term[0].toUpperCase() + term.slice(1)

/** Intake terms as the country calls them: German semesters are WS and SS. */
export function termOptions(country: Country): { value: (typeof TERMS)[number]; label: string }[] {
  return country === 'de'
    ? [{ value: 'winter', label: 'Winter semester (WS)' }, { value: 'summer', label: 'Summer semester (SS)' }]
    : [
        { value: 'fall', label: 'Fall' },
        { value: 'spring', label: 'Spring' },
        { value: 'summer', label: 'Summer' },
        { value: 'winter', label: 'Winter' },
      ]
}

export const termLabel = (term: (typeof TERMS)[number], country: Country) =>
  country === 'de' && term === 'winter' ? 'WS' : country === 'de' && term === 'summer' ? 'SS' : termName(term)
