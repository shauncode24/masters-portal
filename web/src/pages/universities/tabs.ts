export const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'admission', label: 'Requirements' },
  // German programmes only.
  { key: 'credits', label: 'Credit match' },
  { key: 'apply', label: 'Documents & letters' },
  { key: 'money', label: 'Cost & funding' },
  { key: 'fit', label: 'Fit' },
  { key: 'progress', label: 'Tasks & dates' },
  { key: 'decision', label: 'Decision & history' },
] as const

export type TabKey = (typeof TABS)[number]['key']

export const isTab = (value: string | null): value is TabKey => TABS.some((t) => t.key === value)