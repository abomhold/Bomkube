import clsx from 'clsx'
import { LayoutGrid, MessageCircle } from 'lucide-react'

export type MobileTab = 'game' | 'chat'

export interface MobileTabsProps {
  tab: MobileTab
  /** Unread chat messages, shown as a badge on the Chat tab. */
  unread: number
  onTab?: (tab: MobileTab) => void
  /** Pinned to the bottom of the screen (default). The kit shows it in place. */
  fixed?: boolean
}

/** Bottom tab bar at phone width: the game and the chat each get the whole screen. Hidden on wide screens. */
export function MobileTabs({ tab, unread, onTab, fixed = true }: MobileTabsProps) {
  const items = [
    { id: 'game' as const, label: 'Game', Icon: LayoutGrid },
    { id: 'chat' as const, label: 'Chat', Icon: MessageCircle },
  ]
  return (
    <div
      role="tablist"
      aria-label="Game or chat"
      className={clsx(
        'grid grid-cols-2 border-t border-line bg-sidebar',
        fixed && 'fixed inset-x-0 bottom-0 z-30 pb-[env(safe-area-inset-bottom)] lg:hidden',
      )}
    >
      {items.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          onClick={() => onTab?.(id)}
          className={clsx(
            'relative flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold',
            tab === id ? 'text-gold' : 'text-muted',
          )}
        >
          <span className="relative">
            <Icon className="size-5" aria-hidden="true" />
            {unread > 0 && id === 'chat' && (
              <span className="absolute -top-1.5 -right-3 min-w-[18px] rounded-full bg-gold px-1 text-[11px] leading-[18px] text-page">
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
