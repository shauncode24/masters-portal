import type { KeyboardEvent, PointerEvent } from 'react'
import { SIDEBAR, type Size } from '../lib/useSidebar'

const STEP = 16

/** The edge of a side column: drag it, use the arrow keys, or double-click for the usual width. */
export function SidebarHandle({
  width, resize, reset, size = SIDEBAR, label = 'Sidebar width',
}: { width: number; resize: (width: number) => void; reset: () => void; size?: Size; label?: string }) {
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') resize(width <= size.min ? size.collapsed : width - STEP)
    else if (event.key === 'ArrowRight') resize(width < size.min ? size.min : width + STEP)
    else return
    event.preventDefault()
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={size.collapsed}
      aria-valuemax={size.max}
      aria-valuenow={width}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onDoubleClick={reset}
      onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        const handle = event.currentTarget
        // The width is how far the pointer is from the column's left edge.
        if (handle.hasPointerCapture(event.pointerId)) resize(event.clientX - handle.parentElement!.getBoundingClientRect().left)
      }}
      className="absolute inset-y-0 -right-1 w-2 cursor-col-resize touch-none hover:bg-accent/30 active:bg-accent/50"
    />
  )
}
