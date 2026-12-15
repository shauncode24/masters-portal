import type { Country } from './api'

export const COUNTRIES: { code: Country; name: string }[] = [
  { code: 'us', name: 'US' },
  { code: 'de', name: 'Germany' },
]

export const countryName = (code: Country) => COUNTRIES.find((c) => c.code === code)!.name

export const TERMS = ['spring', 'summer', 'fall', 'winter'] as const

export const termName = (term: (typeof TERMS)[number]) => term[0].toUpperCase() + term.slice(1)
