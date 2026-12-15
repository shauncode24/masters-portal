// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { findColors } from './check-colors.mjs'
import { readTheme } from './theme.mjs'

// Built from pieces so this file does not trip the check it is testing.
const hex = '#' + 'fff'
const named = 'r' + 'ed'

describe('colour check', () => {
  it.each([
    `color: ${hex};`,
    `const c = "#${'1a2b3c'}"`,
    `background: ${'rg' + 'b'}(0 0 0 / 0.5);`,
    `className="bg-${'blue'}-500"`,
    `className="text-${'white'}"`,
    `className="bg-[${named}]"`,
    `style={{ color: '${named}' }}`,
    `<path fill="${named}" />`,
    `border: 1px solid ${named};`,
  ])('flags %s', (line) => {
    expect(findColors(line)).not.toHaveLength(0)
  })

  it.each([
    'color: var(--accent);',
    'className="bg-surface text-text-muted border-border"',
    'white-space: nowrap;',
    "document.querySelector('#root')",
    'colour is shown with a red cross',
    'label(value)',
    'background: transparent;',
  ])('allows %s', (line) => {
    expect(findColors(line)).toEqual([])
  })
})

describe('theme reader', () => {
  it('reads both sets from theme.css', () => {
    const { light, dark } = readTheme()
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort())
    expect(dark.background).not.toBe(light.background)
  })

  it('refuses a theme without a dark set', () => {
    expect(() => readTheme(':root { --a: 1; }')).toThrow()
  })
})
