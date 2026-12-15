// Web addresses as people type them: "github.com/me/app", "www.example.com", "https://…".

/**
 * The address with https:// added when no scheme was typed, or null when it cannot be a web
 * address. An empty string stays empty.
 */
export function normalizeUrl(input: string): string | null {
  const typed = input.trim()
  if (!typed) return ''
  if (/\s/.test(typed)) return null
  // Another scheme (ftp:, mailto:, javascript:) is not a web page the app should link to.
  if (/^[a-z][a-z0-9+.-]*:/i.test(typed) && !/^https?:\/\//i.test(typed)) {
    // "localhost:3000" looks like a scheme; let it through below.
    if (!/^localhost:\d+/i.test(typed)) return null
  }
  const full = /^https?:\/\//i.test(typed) ? typed : `https://${typed.replace(/^\/\//, '')}`
  try {
    const { hostname } = new URL(full)
    const plausible = hostname === 'localhost' || /^[^.]+(\.[^.]+)+$/.test(hostname)
    return plausible ? full : null
  } catch {
    return null
  }
}
