import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { refreshAll, SHARED_KEYS } from './refresh'
import { testOptionsFor } from './testScores'

describe('the shared refresh map', () => {
  it('marks every shared view stale after a change', () => {
    const queries = new QueryClient()
    for (const key of SHARED_KEYS) queries.setQueryData([...key, 'x'], 1)
    refreshAll(queries)
    for (const key of SHARED_KEYS) {
      expect(queries.getQueryState([...key, 'x'])?.isInvalidated).toBe(true)
    }
  })

  it('can leave out the view that just changed', () => {
    const queries = new QueryClient()
    queries.setQueryData(['profile'], 1)
    queries.setQueryData(['tasks'], 1)
    refreshAll(queries, ['profile'])
    expect(queries.getQueryState(['profile'])?.isInvalidated).toBe(false)
    expect(queries.getQueryState(['tasks'])?.isInvalidated).toBe(true)
  })

  it('covers programmes, tasks, finance, the dashboard and the calendar', () => {
    const names = SHARED_KEYS.map((k) => k[0])
    for (const wanted of ['programmes', 'programme', 'tasks', 'finance', 'summary', 'calendar', 'visa', 'search']) {
      expect(names).toContain(wanted)
    }
  })
})

describe('the test list follows the country', () => {
  it('has no DMAT in the US', () => {
    expect(testOptionsFor('us').map((o) => o.value)).not.toContain('DMAT')
    expect(testOptionsFor('de').map((o) => o.value)).toContain('DMAT')
  })
})
