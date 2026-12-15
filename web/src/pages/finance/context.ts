import { createContext, useContext } from 'react'
import type { Currency } from '../../lib/finance'
import type { Defaults } from './ExpenseSheet'

export interface FinanceContext {
  currency: Currency
  /** Opens the expense sheet: a saved expense by id, or a new one with these values filled in. */
  open: (target?: string | Defaults) => void
}

export const Finance = createContext<FinanceContext>({ currency: 'INR', open: () => {} })
export const useFinanceContext = () => useContext(Finance)
