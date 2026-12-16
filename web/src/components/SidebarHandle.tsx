import type { KeyboardEvent, PointerEvent } from 'react'
import { COLLAPSED, MAX, MIN } from '../lib/useSidebar'

const STEP = 16

/** The edge of the sidebar: drag it, use the arrow keys, or double-click for the usual width. */
export function SidebarHandle({
  width, resize, reset,
}: { width: number; resize: (width: number) => void; reset: () => void }) {
  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') resize(width <= MIN ? COLLAPSED : width - STEP)
    else if (event.key === 'ArrowRight') resize(width < MIN ? MIN : width + STEP)
    else return
    event.preventDefault()
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Sidebar width"
      aria-valuemin={COLLAPSED}
      aria-valuemax={MAX}
      aria-valuenow={width}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onDoubleClick={reset}
      onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        // The sidebar starts at the left edge, so the pointer's position is the width.
        if (event.currentTarget.hasPointerCapture(event.pointerId)) resize(event.clientX)
      }}
      className="absolute inset-y-0 -right-1 w-2 cursor-col-resize touch-none hover:bg-accent/30 active:bg-accent/50"
    />
  )
}
