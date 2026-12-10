import clsx from 'clsx'
import { Layers, Star } from 'lucide-react'
import { Fragment, useState } from 'react'
import type { StatusIconKind } from '../model/scoreboard'
import { Avatar } from './Avatar'
import { StatusIcon } from './icons'

export interface ScoreRowView {
  seat: number
  name: string
  you: boolean
  current: boolean
  active: boolean
  status: { icon: StatusIconKind; label: string } | null
  tiles: number
  points: number
  /** The row in words, shown when it is tapped. */
  explain: string
}

/**
 * Players as a score table: avatar and name, status icon, tiles left, points played (docs/ui.md).
 * Tiles left is the number that decides the game, so it is the big one. Tap a row to read it in words.
 */
export function Scoreboard({ rows, compact }: { rows: ScoreRowView[]; compact: boolean }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <table aria-label="Scoreboard" className="w-full border-separate border-spacing-y-1 text-sm">
      <thead>
        <tr className="text-muted">
          <th className="pb-1 pl-2 text-left text-[11px] font-bold uppercase tracking-[0.14em]">Players</th>
          <th aria-label="Status" className="w-6" />
          <th aria-label="Tiles left" title="Tiles left" className="w-9 pb-1">
            <Layers className="mx-auto size-4" aria-hidden="true" />
          </th>
          <th aria-label="Points" title="Points played" className="w-10 pb-1">
            <Star className="mx-auto size-4" aria-hidden="true" />
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <Fragment key={r.seat}>
            <tr
              aria-current={r.current ? 'true' : undefined}
              className={clsx('relative', r.current && 'bg-gold/10', !r.active && 'opacity-40')}
            >
              <td
                className={clsx(
                  'rounded-l-lg pl-2',
                  compact ? 'py-1' : 'py-2',
                  r.current && 'shadow-[inset_2px_0_0_var(--color-gold)]',
                )}
              >
                {/* The button's ::after covers the whole row, so a tap anywhere on it counts. */}
                <button
                  type="button"
                  aria-expanded={open === r.seat}
                  onClick={() => setOpen(open === r.seat ? null : r.seat)}
                  className="flex min-w-0 max-w-full items-center gap-2 text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-gold"
                >
                  <Avatar seat={r.seat} name={r.name} />
                  <span className="truncate font-bold">{r.name}</span>
                </button>
              </td>
              <td className="text-center">{r.status && <StatusIcon kind={r.status.icon} label={r.status.label} />}</td>
              <td className="text-center text-lg font-extrabold leading-none tabular-nums">{r.tiles}</td>
              <td className="rounded-r-lg pr-2 text-right text-xs font-bold tabular-nums text-gold/80">{r.points}</td>
            </tr>
            {open === r.seat && (
              <tr>
                <td colSpan={4} className="px-2 pb-1 text-xs leading-snug text-muted">
                  {r.explain}
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </tbody>
    </table>
  )
}
