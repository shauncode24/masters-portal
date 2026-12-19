// A section with the chosen document above it on narrow screens, beside it on wide ones.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { Viewer } from '../../components/profile/Viewer'
import { ViewerContext, type Shown } from '../../components/profile/viewerContext'
import { toReview } from '../../lib/attention'
import type { Profile } from '../../lib/profile'

export function SectionLayout({
  section,
  profile,
  header,
  children,
}: {
  section: string
  profile: Profile
  /** Receives the name of the document under review, if one is open. */
  header?: (review: string | null, close: () => void) => ReactNode
  children: ReactNode
}) {
  const [shown, setShown] = useState<Shown | null>(null)
  const doc = shown && profile.documents.find((d) => d.id === shown.documentId)
  const review = doc
    ? (profile.uploads.find((u) => u.slot === doc.slot)?.label ?? doc.title)
    : null

  // Arriving from the review queue: the document opens beside the form, at the first flagged value.
  const [params] = useSearchParams()
  const reviewing = params.has('review')
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!reviewing) return
    setShown(toReview(profile, section))
    const later = window.setTimeout(() => {
      const flagged = [...(body.current?.querySelectorAll('[data-review]') ?? [])]
      flagged.find((el) => el.getClientRects().length)?.scrollIntoView?.({ block: 'center' })
    }, 300)
    return () => window.clearTimeout(later)
    // Once on arrival, not again each time the profile changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reviewing])

  return (
    <ViewerContext.Provider value={setShown}>
      {header?.(review, () => setShown(null))}
      <div className={doc ? 'grid items-start gap-6 lg:grid-cols-[2fr_3fr]' : ''}>
        {doc && (
          <div className="min-w-0 lg:sticky lg:top-20">
            <Viewer
              key={doc.id}
              doc={doc}
              page={shown.page}
              onPage={(page) => setShown({ documentId: doc.id, page })}
              onClose={() => setShown(null)}
            />
          </div>
        )}
        <div ref={body} className="min-w-0 space-y-4">{children}</div>
      </div>
    </ViewerContext.Provider>
  )
}
