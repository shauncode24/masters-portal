export const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'admission', label: 'Admission' },
  // German programmes only.
  { key: 'credits', label: 'Credit match' },
  { key: 'apply', label: 'Application' },
  { key: 'money', label: 'Money' },
  { key: 'fit', label: 'Fit' },
  { key: 'progress', label: 'Tasks & decision' },
] as const

export type TabKey = (typeof TABS)[number]['key']

export const isTab = (value: string | null): value is TabKey => TABS.some((t) => t.key === value)
