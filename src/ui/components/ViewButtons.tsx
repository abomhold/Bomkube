import clsx from 'clsx'
import { History, MessageCircle } from 'lucide-react'

export type PhoneView = 'game' | 'chat' | 'history'

export interface ViewButtonsProps {
  view: PhoneView
  /** Unread chat messages, shown as a badge on Chat. */
  unread: number
  /** Local games have nobody to chat with. */
  chat?: boolean
  onView?: (view: PhoneView) => void
}

/** Phones: Chat and History open in place of the board; tapping the open one goes back (AC-UI-6). */
export function ViewButtons({ view, unread, chat = true, onView }: ViewButtonsProps) {
  const items = [
    ...(chat
      ? [{ id: 'chat' as const, label: unread > 0 ? `Chat, ${unread} unread` : 'Chat', Icon: MessageCircle }]
      : []),
    { id: 'history' as const, label: 'History', Icon: History },
  ]
  return (
    <span className="-my-1.5 flex">
      {items.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          aria-label={label}
          title={label}
          aria-pressed={view === id}
          onClick={() => onView?.(view === id ? 'game' : id)}
          className={clsx(
            'relative grid h-10 w-11 place-items-center rounded-xl hover:bg-line',
            view === id ? 'text-gold' : 'text-muted',
          )}
        >
          <Icon className="size-5" aria-hidden="true" />
          {id === 'chat' && unread > 0 && (
            <span className="absolute top-0.5 right-0.5 min-w-[17px] rounded-full bg-gold px-1 text-center text-[11px] leading-[17px] font-bold text-page">
              {unread}
            </span>
          )}
        </button>
      ))}
    </span>
  )
}
