import clsx from 'clsx'
import { Timer } from 'lucide-react'
import type { Sync } from '../contract'
import { SyncBadge } from './SyncBadge'

export interface HeaderProps {
  room: { code: string; hue: number }
  sync: Sync
  pool: number
  /** "Your turn · 1:42", "Maya's turn". */
  turn: string
  yourTurn: boolean
  /** Under 15 s: the pill pulses. */
  urgent?: boolean
}

/** Logo · room · sync on the left; pool and the turn pill on the right. */
export function Header({ room, sync, pool, turn, yourTurn, urgent }: HeaderProps) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 max-lg:flex-nowrap max-lg:gap-x-2">
      <span className="max-lg:hidden">
        <Logo />
      </span>
      <span
        className="inline-flex items-center gap-2 rounded-full border border-line-strong px-3 py-1 text-[13px] text-muted max-lg:px-2 max-lg:text-xs"
        title="Rooms are identified by their link. This code helps you tell rooms apart."
      >
        <span className="size-2 rounded-full" style={{ background: `hsl(${room.hue} 70% 60%)` }} />
        Room <b className="font-mono tracking-wider text-ink">{room.code}</b>
      </span>
      <SyncBadge sync={sync} />
      <span className="ml-auto text-sm whitespace-nowrap text-muted max-lg:text-xs">
        Pool <b className="ml-1 text-ink">{pool} tiles</b>
      </span>
      <span
        className={clsx(
          'inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-bold whitespace-nowrap max-lg:px-2.5 max-lg:py-1',
          yourTurn ? 'bg-gold text-page' : 'border border-gold/60 text-gold',
          urgent && 'animate-pulse',
        )}
      >
        <Timer className="size-4" aria-hidden="true" />
        {turn}
      </span>
    </header>
  )
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
      <span className="flex gap-[3px]" aria-hidden="true">
        <span className="h-5 w-3.5 rounded-[3px] bg-[#fbf7ee]" />
        <span className="h-5 w-3.5 rounded-[3px] bg-gold" />
        <span className="h-5 w-3.5 rounded-[3px] bg-[#fbf7ee]" />
      </span>
      Tiles
    </span>
  )
}
