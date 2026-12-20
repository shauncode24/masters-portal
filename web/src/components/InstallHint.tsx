import { Share, X } from 'lucide-react'
import { useState, useSyncExternalStore } from 'react'
import { installPrompt, needsIosHint } from '../lib/install'
import { Button } from './ui'

const DISMISSED = 'install-hint-dismissed'

export function InstallHint() {
  const prompt = useSyncExternalStore(installPrompt.subscribe, installPrompt.get)
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISSED) === 'yes')
  const ios = needsIosHint(
    navigator,
    window.matchMedia?.('(display-mode: standalone)').matches ?? false,
  )
  if (dismissed || (!prompt && !ios)) return null

  function dismiss() {
    localStorage.setItem(DISMISSED, 'yes')
    setDismissed(true)
  }

  async function install() {
    await prompt?.prompt()
    installPrompt.clear()
  }

  return (
    <aside className="mb-4 flex items-center gap-3 rounded-lg border border-border bg-surface py-2 pl-4 pr-2 text-sm">
      {ios ? (
        <p className="flex-1">
          Install this app: tap <Share aria-label="Share" className="inline size-4 align-text-bottom" />{' '}
          in Safari, then <strong>Add to Home Screen</strong>.
        </p>
      ) : (
        <>
          <p className="flex-1">Install this app on your device.</p>
          <Button onClick={install}>Install</Button>
        </>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss" title="Dismiss"
        className="flex size-11 shrink-0 items-center justify-center rounded-lg text-text-muted"
      >
        <X aria-hidden className="size-5" />
      </button>
    </aside>
  )
}
