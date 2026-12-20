import { CircleCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SAVED_EVENT } from '../lib/saved'

export function SavedToast() {
  const [shown, setShown] = useState<{ text: string; at: number } | null>(null)
  useEffect(() => {
    const show = (event: Event) => setShown({ text: (event as CustomEvent<string>).detail, at: Date.now() })
    window.addEventListener(SAVED_EVENT, show)
    return () => window.removeEventListener(SAVED_EVENT, show)
  }, [])
  useEffect(() => {
    if (!shown) return
    const timer = setTimeout(() => setShown(null), 2500)
    return () => clearTimeout(timer)
  }, [shown])
  // The region is always there, so screen readers hear what is put into it.
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 lg:bottom-6">
      {shown && (
        <p className="flex items-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2 text-sm font-medium shadow-card">
          <CircleCheck aria-hidden className="size-4 text-success" />
          {shown.text}
        </p>
      )}
    </div>
  )
}
