// Light or dark. The choice is per device; without one the app is light.
import { useSyncExternalStore } from 'react'

export type ThemeChoice = 'light' | 'dark' | 'system'

const KEY = 'theme'
const listeners = new Set<() => void>()
const device = () => window.matchMedia?.('(prefers-color-scheme: dark)')

export function themeChoice(): ThemeChoice {
  const stored = localStorage.getItem(KEY)
  return stored === 'dark' || stored === 'system' ? stored : 'light'
}

export function currentTheme(): 'light' | 'dark' {
  const choice = themeChoice()
  if (choice !== 'system') return choice
  return device()?.matches ? 'dark' : 'light'
}

function apply() {
  document.documentElement.dataset.theme = currentTheme()
  const background = getComputedStyle(document.documentElement).getPropertyValue('--background')
  if (background) {
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.setAttribute('content', background.trim())
    }
  }
  listeners.forEach((listener) => listener())
}

export function setTheme(choice: ThemeChoice) {
  localStorage.setItem(KEY, choice)
  apply()
}

device()?.addEventListener('change', apply)
// The browser bar starts light, so correct it for a saved dark choice.
apply()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useTheme = () => useSyncExternalStore(subscribe, currentTheme)
export const useThemeChoice = () => useSyncExternalStore(subscribe, themeChoice)
