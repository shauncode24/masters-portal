// Calculation warnings closed on this device. The panel, the section tabs and the lists of
// things to check all read this. A warning whose wording changes is a new one and shows again.
import { useSyncExternalStore } from 'react'

const KEY = 'dismissed-flags'
const listeners = new Set<() => void>()

const stored = () => {
  try {
    return localStorage.getItem(KEY) ?? '[]'
  } catch {
    return '[]'
  }
}

const list = (): string[] => {
  try {
    return JSON.parse(stored()) as string[]
  } catch {
    return []
  }
}

/** The flags still to be shown. */
export function openFlags<T extends { code: string; message: string }>(flags: T[] = []) {
  const closed = list()
  return flags.filter((f) => !closed.includes(f.code + f.message))
}

export function dismissFlag(flag: { code: string; message: string }) {
  localStorage.setItem(KEY, JSON.stringify([...list(), flag.code + flag.message]))
  for (const listener of listeners) listener()
}

/** Redraws the caller when a warning is closed. */
export function useDismissed() {
  useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, stored)
}
