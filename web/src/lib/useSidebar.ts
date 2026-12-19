// The width of a side column (the app's sidebar, the Copilot's chats), kept per device.
// Dragged narrow enough, it collapses.
import { useState } from 'react'

export interface Size {
  key: string
  collapsed: number
  min: number
  max: number
  initial: number
}

export const SIDEBAR: Size = { key: 'sidebar', collapsed: 64, min: 176, max: 320, initial: 208 }
export const CHATS: Size = { key: 'copilot-side', collapsed: 44, min: 224, max: 448, initial: 272 }

interface Stored {
  width: number
  collapsed: boolean
}

const clamp = (width: number, size: Size) => Math.min(size.max, Math.max(size.min, Math.round(width)))

function load(size: Size): Stored {
  try {
    const stored = JSON.parse(localStorage.getItem(size.key) ?? '') as Stored
    return { width: clamp(stored.width || size.initial, size), collapsed: !!stored.collapsed }
  } catch {
    return { width: size.initial, collapsed: false }
  }
}

export function useSidebar(size: Size = SIDEBAR) {
  const [state, setState] = useState(() => load(size))
  const save = (next: Stored) => {
    localStorage.setItem(size.key, JSON.stringify(next))
    setState(next)
  }
  return {
    collapsed: state.collapsed,
    width: state.collapsed ? size.collapsed : state.width,
    toggle: () => save({ ...state, collapsed: !state.collapsed }),
    /** Dragging well inside the narrowest width collapses it; the last width is remembered. */
    resize: (width: number) =>
      save(
        width < (size.min + size.collapsed) / 2
          ? { ...state, collapsed: true }
          : { width: clamp(width, size), collapsed: false },
      ),
    reset: () => save({ width: size.initial, collapsed: false }),
  }
}
