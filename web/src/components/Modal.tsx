import { useEffect, useRef, type ReactNode } from 'react'

/**
 * A dialog over the page. The browser keeps the focus inside it. Escape and every close button ask
 * first when something was typed and not saved.
 */
export function Modal({
  label,
  dirty,
  onClose,
  className,
  children,
}: {
  label: string
  dirty: boolean
  onClose: () => void
  className: string
  children: (close: () => void) => ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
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
