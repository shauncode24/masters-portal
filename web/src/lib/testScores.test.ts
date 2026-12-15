import { describe, expect, it } from 'vitest'
import { calculateOverall, ieltsOverall, kindOf } from './testScores'

const parts = (...scores: number[]) => (names: string[]) =>
  names.map((name, i) => ({ name, score: String(scores[i]) }))

describe('overall scores', () => {
  it('rounds IELTS to the nearest half band, .25 and .75 upward', () => {
    expect(ieltsOverall(6.5 + 6.5 + 6 + 6)).toBe('6.5') // mean 6.25
    expect(ieltsOverall(7 + 7 + 6.5 + 7)).toBe('7.0') // mean 6.875
    expect(ieltsOverall(6 + 6 + 6 + 6.5)).toBe('6.0') // mean 6.125
    expect(ieltsOverall(6.5 + 6.5 + 6.5 + 6)).toBe('6.5') // mean 6.375
    expect(ieltsOverall(6.5 + 7 + 7 + 6.5)).toBe('7.0') // mean 6.75
  })

  it('adds TOEFL and DMAT parts, and Verbal with Quantitative for the GRE', () => {
    const toefl = kindOf('TOEFL')
    expect(calculateOverall(toefl, parts(25, 28, 22, 24)(toefl.sections))).toBe('99')
    const dmat = kindOf('dmat')
    expect(calculateOverall(dmat, parts(153, 150)(dmat.sections))).toBe('303')
    const gre = kindOf('GRE')
    expect(calculateOverall(gre, parts(164, 161, 4.5)(gre.sections))).toBe('325')
  })

  it('waits until every needed part is filled in', () => {
    const ielts = kindOf('IELTS')
    const partial = ielts.sections.map((name, i) => ({ name, score: i < 3 ? '7' : '' }))
    expect(calculateOverall(ielts, partial)).toBe('')
  })
})
