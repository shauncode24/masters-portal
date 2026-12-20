import { useEffect, useRef, type ReactNode } from 'react'

/**
 * A dialog over the page. The browser keeps the focus inside it. Escape, every close button and,
 * with `outside`, a click beside it ask first when something was typed and not saved.
 */
export function Modal({
  label,
  dirty,
  onClose,
  className,
  outside,
  children,
}: {
  label: string
  dirty: boolean
  onClose: () => void
  className: string
  /** A click on the page around it closes it too. */
  outside?: boolean
  children: (close: () => void) => ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Where the press began, so that selecting text and letting go outside does not close it.
  const pressedOutside = useRef(false)
  const close = () => {
    if (!dirty || window.confirm('Discard what you typed?')) onClose()
  }

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        close()
      }}
      onMouseDown={(event) => {
        pressedOutside.current = event.target === event.currentTarget
      }}
      // The content fills the dialog, so a click on the dialog itself is on the backdrop.
      onClick={(event) => {
        if (outside && pressedOutside.current && event.target === event.currentTarget) close()
      }}
      // A file picker inside sends its own cancel event; only the dialog's counts.
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        close()
      }}
      className={`m-auto mb-0 max-h-dvh w-full max-w-2xl overflow-hidden rounded-t-2xl border border-border bg-background p-0 text-text backdrop:bg-overlay sm:mb-auto sm:max-h-[90dvh] sm:w-[calc(100%-2rem)] sm:rounded-2xl ${className}`}
    >
      {children(close)}
    </dialog>
  )
}
