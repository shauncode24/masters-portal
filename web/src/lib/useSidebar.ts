// The width of the desktop sidebar, kept per device. Narrow enough, it becomes icons only.
import { useState } from 'react'

const KEY = 'sidebar'
export const COLLAPSED = 64
export const MIN = 176
export const MAX = 320
const DEFAULT = 208

interface Stored {
  width: number
  collapsed: boolean
}

const clamp = (width: number) => Math.min(MAX, Math.max(MIN, Math.round(width)))

function load(): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '') as Stored
    return { width: clamp(stored.width || DEFAULT), collapsed: !!stored.collapsed }
  } catch {
    return { width: DEFAULT, collapsed: false }
  }
}

export function useSidebar() {
  const [state, setState] = useState(load)
  const save = (next: Stored) => {
    localStorage.setItem(KEY, JSON.stringify(next))
    setState(next)
  }
  return {
    collapsed: state.collapsed,
    width: state.collapsed ? COLLAPSED : state.width,
    toggle: () => save({ ...state, collapsed: !state.collapsed }),
    /** Dragging well inside the narrowest width collapses it; the last width is remembered. */
    resize: (width: number) =>
      save(width < (MIN + COLLAPSED) / 2 ? { ...state, collapsed: true } : { width: clamp(width), collapsed: false }),
    reset: () => save({ width: DEFAULT, collapsed: false }),
  }
}
