// The column beside the chat: drag its edge to widen it, or hide it.
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import type { ReactNode } from 'react'
import { SidebarHandle } from '../../components/SidebarHandle'
import { CHATS, type useSidebar } from '../../lib/useSidebar'

const toggle =
  'flex size-11 items-center justify-center rounded-md border border-border bg-surface text-text-muted hover:text-text lg:size-9'

export function SidePanel({ panel, children }: { panel: ReturnType<typeof useSidebar>; children: ReactNode }) {
  return (
    <aside className="relative min-w-0 space-y-3">
      {panel.collapsed ? (
        <button type="button" className={toggle} aria-label="Show chats and sharing" title="Show chats and sharing" onClick={panel.toggle}>
          <PanelLeftOpen aria-hidden className="size-4" />
        </button>
      ) : (
        <>
          {/* Sits in the corner of the first card, so the column lines up with the chat. */}
          <button type="button" className={`${toggle} absolute top-2 right-2 z-[1]`} aria-label="Hide chats and sharing" title="Hide chats and sharing" onClick={panel.toggle}>
            <PanelLeftClose aria-hidden className="size-4" />
          </button>
          <div className="space-y-5">{children}</div>
        </>
      )}
      <SidebarHandle width={panel.width} resize={panel.resize} reset={panel.reset} size={CHATS} label="Chat list width" />
    </aside>
  )
}
