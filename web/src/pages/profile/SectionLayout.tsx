// A section with the chosen document above it on narrow screens, beside it on wide ones.
import { useState, type ReactNode } from 'react'
import { Viewer } from '../../components/profile/Viewer'
import { ViewerContext, type Shown } from '../../components/profile/viewerContext'
import type { Profile } from '../../lib/profile'

export function SectionLayout({
  profile,
  header,
  children,
}: {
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
        <div className="min-w-0 space-y-4">{children}</div>
      </div>
    </ViewerContext.Provider>
  )
}
