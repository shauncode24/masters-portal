import { WifiOff } from 'lucide-react'
import { useOnline } from '../lib/useOnline'

export function OfflineBanner() {
  if (useOnline()) return null
  return (
    <p
      role="status"
      className="flex items-center justify-center gap-2 border-b border-border bg-surface px-4 py-2 text-sm"
    >
      <WifiOff aria-hidden className="size-4 shrink-0 text-warning" />
      You are offline. Nothing can be loaded or saved until you reconnect.
    </p>
  )
}
