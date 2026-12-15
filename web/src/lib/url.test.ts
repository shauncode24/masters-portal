import { describe, expect, it } from 'vitest'
import { normalizeUrl } from './url'

describe('normalizeUrl', () => {
  it('takes addresses in many forms', () => {
    expect(normalizeUrl('www.google.com')).toBe('https://www.google.com')
    expect(normalizeUrl('google.com')).toBe('https://google.com')
    expect(normalizeUrl('github.com/me/app')).toBe('https://github.com/me/app')
    expect(normalizeUrl('http://example.org/a?b=1')).toBe('http://example.org/a?b=1')
    expect(normalizeUrl('//example.org')).toBe('https://example.org')
    expect(normalizeUrl('  HTTPS://Example.com  ')).toBe('HTTPS://Example.com')
    expect(normalizeUrl('localhost:3000')).toBe('https://localhost:3000')
  })
  it('keeps empty input empty and refuses what is not a web address', () => {
    expect(normalizeUrl('')).toBe('')
    expect(normalizeUrl('hello')).toBeNull()
    expect(normalizeUrl('two words.com')).toBeNull()
    expect(normalizeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeUrl('mailto:a@b.com')).toBeNull()
    expect(normalizeUrl('ftp://x.com')).toBeNull()
  })
})
