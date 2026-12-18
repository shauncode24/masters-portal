import { call } from './api'

/** Fetches a file with the signed-in request (a plain link would have no token) and saves it. */
export async function saveFile(request: Parameters<typeof call<unknown>>[0], name: string) {
  const blob = (await call(request)) as Blob
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}
