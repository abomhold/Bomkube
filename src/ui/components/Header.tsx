import clsx from 'clsx'
import { LogOut, Timer } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Sync } from '../contract'
import { StatusChip } from './StatusChip'

export interface HeaderProps {
  /** Null in a local game, which has no room and no connections (docs/demo.md). */
  room: { code: string; hue: number } | null
  sync: Sync
  /** Phones: the Chat and History buttons, beside the room chip. */
  views?: ReactNode | undefined
  pool: number
  /** "Your turn · 1:42", "Maya's turn". */
  turn: string
  /** Changes when the turn passes (the seat on turn): the pill is replaced and animates in. */
  turnKey?: number | string | undefined
  yourTurn: boolean
  /** Under 15 s: the pill pulses. */
  urgent?: boolean | undefined
  /** Shows a Leave button (local games: back to setup). */
  onLeave?: (() => void) | undefined
}

/** Room/connection chip on the left; pool and the turn pill on the right. No wordmark during a game. */
export function Header({ room, sync, views, pool, turn, turnKey, yourTurn, urgent, onLeave }: HeaderProps) {
  return (
    <header className="flex items-center gap-x-3 max-lg:gap-x-2">
      {room && <StatusChip room={room} sync={sync} />}
      {views}
      <span className="ml-auto text-[13px] whitespace-nowrap text-muted max-lg:text-xs" title="Tiles left to draw">
        Pool <b className="text-ink">{pool}</b>
      </span>
      <span
        key={turnKey}
        data-testid="turn-pill"
        className={clsx(
          'inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-bold whitespace-nowrap max-lg:px-2.5 max-lg:py-1',
          yourTurn ? 'bg-gold text-page' : 'border border-gold/60 text-gold',
          urgent ? 'animate-pulse' : 'animate-turn-in',
          'motion-reduce:animate-none',
        )}
      >
        <Timer className="size-4" aria-hidden="true" />
        {turn}
      </span>
      {onLeave && (
        <button
          type="button"
          onClick={onLeave}
          aria-label="Leave game"
          title="Leave game"
          className="grid size-8 place-items-center rounded-full text-muted hover:bg-line hover:text-ink"
        >
          <LogOut className="size-4" aria-hidden="true" />
        </button>
      )}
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
