/** Chrome and Android offer installing through an event that fires early, so catch it here. */
export interface InstallPrompt extends Event {
  prompt(): Promise<void>
}

let deferred: InstallPrompt | null = null
const listeners = new Set<() => void>()

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  deferred = event as InstallPrompt
  listeners.forEach((listener) => listener())
})

export const installPrompt = {
  get: () => deferred,
  clear() {
    deferred = null
    listeners.forEach((listener) => listener())
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
}

/** Safari on iPhone and iPad has no install event; the user has to use the Share menu. */
export function needsIosHint(
  nav: { userAgent: string; maxTouchPoints: number; standalone?: boolean },
  standaloneDisplay: boolean,
) {
  const ios =
    /iPhone|iPad|iPod/.test(nav.userAgent) ||
    // iPadOS presents itself as a Mac.
    (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1)
  return ios && !nav.standalone && !standaloneDisplay
}
