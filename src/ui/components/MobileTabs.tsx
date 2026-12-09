import clsx from 'clsx'
import { LayoutGrid, MessageCircle } from 'lucide-react'

export type MobileTab = 'game' | 'chat'

export interface MobileTabsProps {
  tab: MobileTab
  /** Unread chat messages, shown as a badge on the Chat tab. */
  unread: number
  onTab?: (tab: MobileTab) => void
}

/**
 * The rail down the left edge on phones (landscape): Game and Chat each get the screen.
 * Hidden on wide screens, where chat sits in the sidebar.
 */
export function MobileTabs({ tab, unread, onTab }: MobileTabsProps) {
  const items = [
    { id: 'game' as const, label: 'Game', Icon: LayoutGrid },
    { id: 'chat' as const, label: 'Chat', Icon: MessageCircle },
  ]
  return (
    <div
      role="tablist"
      aria-label="Game or chat"
      aria-orientation="vertical"
      className="flex h-full w-14 flex-col border-r border-line bg-sidebar pl-[env(safe-area-inset-left)]"
    >
      {items.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          onClick={() => onTab?.(id)}
          className={clsx(
            'flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-bold',
            tab === id ? 'text-gold' : 'text-muted',
          )}
        >
          <span className="relative">
            <Icon className="size-5" aria-hidden="true" />
            {unread > 0 && id === 'chat' && (
              <span className="absolute -top-1.5 -right-3 min-w-[18px] rounded-full bg-gold px-1 text-center text-[11px] leading-[18px] text-page">
                {unread}
              </span>
            )}
          </span>
          {label}
        </button>
      ))}
    </div>
  )
}
