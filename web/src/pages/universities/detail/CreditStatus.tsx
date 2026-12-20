// How a German programme's credit requirement stands, in a few words.
import { type Match } from '../../../lib/credits'

export const OUTCOMES: Record<Match['outcome'], [string, 'success' | 'warning' | 'danger' | 'neutral']> = {
  no_rules: ['No rules yet', 'neutral'],
  cannot_tell: ['Cannot tell yet', 'warning'],
  sufficient: ['Looks sufficient', 'success'],
  sufficient_if_passed: ['Sufficient if you pass', 'success'],
  may_be_conditional: ['Short, may be conditional', 'warning'],
  short: ['Short', 'danger'],
  short_beyond_limit: ['Short beyond the limit', 'danger'],
}
