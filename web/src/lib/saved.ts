// A short confirmation after anything that changes data, raised from one place (the API client)
// so no screen can forget it.
export const SAVED_EVENT = 'app:saved'

/** Calls that change nothing the person would call saved, or that show their own result. */
const QUIET =
  /\/api\/(copilot\/(messages|instant|summary|programmes|proposals\/[^/]+\/dismiss)|syllabus\/typed\/(read|preview)|documents\/[^/]+\/(read-region|extract)|settings\/export|me\/consent)/

export function announce(request: Request) {
  const path = new URL(request.url).pathname
  if (request.method === 'GET' || QUIET.test(path)) return
  const text = request.method === 'DELETE' ? 'Deleted' : path === '/api/documents' ? 'Uploaded' : 'Saved'
  window.dispatchEvent(new CustomEvent(SAVED_EVENT, { detail: text }))
}
