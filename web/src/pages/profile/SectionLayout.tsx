// A section with the chosen document above it on narrow screens, beside it on wide ones.
import { useState, type ReactNode } from 'react'
import { Viewer } from '../../components/profile/Viewer'
import { ViewerContext, type Shown } from '../../components/profile/viewerContext'
import type { Profile } from '../../lib/profile'

export function SectionLayout({ profile, children }: { profile: Profile; children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null)
  const doc = shown && profile.documents.find((d) => d.id === shown.documentId)

  return (
    <ViewerContext.Provider value={setShown}>
      <div className={doc ? 'grid items-start gap-4 lg:grid-cols-2' : 'max-w-2xl'}>
        {doc && (
          <div className="min-w-0 lg:sticky lg:top-20 lg:order-2">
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
