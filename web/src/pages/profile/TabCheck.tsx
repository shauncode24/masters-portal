// The box that opens from a section tab marked for a look: why it is marked, and a way to ignore it.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Notice } from '../../components/ui'
import { api, call } from '../../lib/api'
import type { Cause } from '../../lib/attention'
import { dismissFlag } from '../../lib/dismissed'
import { asInput, useProfileChange } from '../../lib/profile'

const WIDTH = 288

export function TabCheck({ label, causes, children }: { label: string; causes: Cause[]; children: ReactNode }) {
  // Placed on the screen rather than in the tab strip, which scrolls and would cut it off.
  const [at, setAt] = useState<{ top: number; left: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const confirm = useProfileChange(async (records: NonNullable<Cause['records']>) => {
    let latest
    for (const record of records) {
      latest = await call(api.POST('/api/profile/confirm', { body: asInput(record) }))
    }
    return latest!
  })

  function open() {
    const rect = box.current!.getBoundingClientRect()
    setAt({ top: rect.bottom, left: Math.max(8, Math.min(rect.left, window.innerWidth - WIDTH - 8)) })
  }

  useEffect(() => {
    if (!at) return
    const close = () => setAt(null)
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close()
    window.addEventListener('scroll', close, true)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', close, true)
      document.removeEventListener('keydown', onKey)
    }
  }, [at])

  return (
    <div
      ref={box}
      className="flex shrink-0"
      onMouseEnter={open}
      onMouseLeave={() => setAt(null)}
      onFocus={open}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setAt(null)}
    >
      {children}
      {at && (
        // The padding bridges the gap, so the pointer can move into the box.
        <div className="fixed z-20 pt-1" style={{ ...at, width: WIDTH }}>
          <div
            role="dialog"
            aria-label={`Why ${label} is marked`}
            className="space-y-3 rounded-lg border border-border bg-surface p-3 text-xs shadow-card"
          >
            <ul className="space-y-3">
              {causes.map((cause) => (
                <li key={cause.code + cause.message} className="space-y-1">
                  <p>{cause.message}</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    busy={Boolean(cause.records) && confirm.isPending}
                    onClick={() => (cause.records ? confirm.mutate(cause.records) : dismissFlag(cause))}
                  >
                    Ignore
                  </Button>
                </li>
              ))}
            </ul>
            {confirm.error && <Notice tone="danger">{confirm.error.message}</Notice>}
          </div>
        </div>
      )}
    </div>
  )
}
