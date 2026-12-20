// Finance: types, queries, and money formatting.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { api, call } from './api'
import type { components } from './api-schema'
import { useAccount } from './me'
import { refreshAll } from './refresh'

type Schemas = components['schemas']
export type Summary = Schemas['FinanceSummary']
export type ExpenseOut = Schemas['ExpenseOut']
export type ExpenseIn = Schemas['ExpenseIn']
export type BudgetOut = Schemas['BudgetOut']
export type BudgetIn = Schemas['BudgetIn']
export type RateList = Schemas['RateList']
export type ProgrammeCost = Schemas['ProgrammeCost']
export type Insight = Schemas['Insight']
export type Currency = Summary['currency']
export type Stage = Summary['stages'][number]['stage']
export type Category = ExpenseOut['category']
export type ExpenseStatus = ExpenseOut['status']
export type Horizon = Summary['horizon']

export const CURRENCIES: Currency[] = ['INR', 'USD', 'EUR']

export const STAGES: { value: Stage; label: string }[] = [
  { value: 'application', label: 'Application' },
  { value: 'admission', label: 'Admission' },
  { value: 'visa', label: 'Visa & prep' },
  { value: 'relocation', label: 'Relocation' },
  { value: 'study', label: 'During study' },
]
export const stageName = (stage: Stage) => STAGES.find((s) => s.value === stage)!.label

export const CATEGORIES: { value: Category; label: string; stage: Stage }[] = [
  { value: 'application_fee', label: 'Application fee', stage: 'application' },
  { value: 'test', label: 'Test or score report', stage: 'application' },
  { value: 'documents', label: 'Documents and evaluation', stage: 'application' },
  { value: 'deposit', label: 'Enrollment deposit', stage: 'admission' },
  { value: 'tuition', label: 'Tuition and fees', stage: 'study' },
  { value: 'visa_fee', label: 'Visa and immigration fee', stage: 'visa' },
  { value: 'blocked_account', label: 'Blocked account or proof of funds', stage: 'visa' },
  { value: 'insurance', label: 'Insurance', stage: 'visa' },
  { value: 'housing', label: 'Housing', stage: 'relocation' },
  { value: 'flight', label: 'Flight and travel', stage: 'relocation' },
  { value: 'living', label: 'Living costs', stage: 'study' },
  { value: 'books', label: 'Books and supplies', stage: 'study' },
  { value: 'other', label: 'Other', stage: 'application' },
]
export const categoryName = (value: Category) => CATEGORIES.find((c) => c.value === value)!.label

export const STATUSES: { value: ExpenseStatus; label: string }[] = [
  { value: 'estimated', label: 'Estimated' },
  { value: 'planned', label: 'Planned' },
  { value: 'due', label: 'Due' },
  { value: 'paid', label: 'Paid' },
]

// Money ----------------------------------------------------------------------------------------

const LOCALE: Record<Currency, string> = { INR: 'en-IN', USD: 'en-US', EUR: 'en-IE' }
const SYMBOL: Record<Currency, string> = { INR: '₹', USD: '$', EUR: '€' }
export const symbol = (currency: Currency) => SYMBOL[currency]

/** "₹64,964", or in short form "₹13.2 L" (lakh) and "$13.2K". */
export function formatMoney(value: string | number | null | undefined, currency: Currency, short = false) {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  const sign = n < 0 ? '-' : ''
  const abs = Math.abs(n)
  if (short && currency === 'INR' && abs >= 100000) {
    return abs >= 10000000
      ? `${sign}₹${(abs / 10000000).toFixed(2)} Cr`
      : `${sign}₹${(abs / 100000).toFixed(1)} L`
  }
  if (short && currency !== 'INR' && abs >= 1000) {
    const compact = new Intl.NumberFormat(LOCALE[currency], { notation: 'compact', maximumFractionDigits: 1 })
    return `${sign}${SYMBOL[currency]}${compact.format(abs)}`
  }
  return `${sign}${SYMBOL[currency]}${new Intl.NumberFormat(LOCALE[currency], { maximumFractionDigits: abs < 100 && abs % 1 ? 2 : 0 }).format(abs)}`
}

export const monthLabel = (key: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' }).format(new Date(`${key}-01T00:00:00`))

// Currency choice ------------------------------------------------------------------------------

const KEY = 'finance-currency'

/** The currency amounts are shown in. Kept on this device. */
export function useCurrency(): [Currency, (currency: Currency) => void] {
  const { preferences } = useAccount()
  const fallback = preferences.display_currency ?? preferences.budget_currency
  const [currency, set] = useState<Currency>(() => {
    const stored = localStorage.getItem(KEY)
    return CURRENCIES.includes(stored as Currency) ? (stored as Currency) : fallback
  })
  return [
    currency,
    (next) => {
      localStorage.setItem(KEY, next)
      set(next)
    },
  ]
}

// Queries --------------------------------------------------------------------------------------

export function useSummary(currency: Currency, horizon: Horizon) {
  const country = useAccount().preferences.country
  return useQuery({
    queryKey: ['finance', 'summary', currency, horizon, country],
    queryFn: () => call(api.GET('/api/finance/summary', { params: { query: { currency, horizon } } })),
  })
}

export function useExpenses(currency: Currency) {
  const country = useAccount().preferences.country
  return useQuery({
    queryKey: ['finance', 'expenses', currency, country],
    queryFn: () => call(api.GET('/api/finance/expenses', { params: { query: { currency } } })),
  })
}

export function useBudgets(currency: Currency) {
  const country = useAccount().preferences.country
  return useQuery({
    queryKey: ['finance', 'budgets', currency, country],
    queryFn: () => call(api.GET('/api/finance/budgets', { params: { query: { currency } } })),
  })
}

export function useRates() {
  return useQuery({ queryKey: ['finance', 'rates'], queryFn: () => call(api.GET('/api/finance/rates')) })
}

export function useProgrammeCosts(currency: Currency, living: number | null) {
  const country = useAccount().preferences.country
  return useQuery({
    queryKey: ['finance', 'programmes', currency, living, country],
    queryFn: () =>
      call(
        api.GET('/api/finance/programmes', {
          params: { query: { currency, ...(living === null ? {} : { living_monthly: living }) } },
        }),
      ),
    placeholderData: (previous) => previous,
  })
}

/** Anything about money changed, so every view of it, the calendar and the dashboard are stale. */
export function useFinanceAction<T, R = unknown>(action: (input: T) => Promise<R>) {
  const queries = useQueryClient()
  return useMutation({
    mutationFn: action,
    onSuccess: () => refreshAll(queries),
  })
}

export const refreshRates = () => call(api.POST('/api/finance/rates/refresh'))

/** Fetches today's rates from Frankfurter once when the stored ones are missing or old. */
export function useAutoRates() {
  const rates = useRates()
  const queries = useQueryClient()
  const tried = useRef(false)
  const refresh = useMutation({
    mutationFn: refreshRates,
    onSuccess: (data) => {
      queries.setQueryData(['finance', 'rates'], data)
      refreshAll(queries, ['finance'])
      void queries.invalidateQueries({ queryKey: ['finance'] })
    },
  })
  useEffect(() => {
    if (rates.data?.stale && !tried.current) {
      tried.current = true
      refresh.mutate()
    }
  }, [rates.data?.stale, refresh])
  return { rates, refresh }
}
