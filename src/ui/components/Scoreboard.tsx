import clsx from 'clsx'
import { Layers, Star } from 'lucide-react'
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
}

/** Players as a score table: avatar and name, status icon, tiles left, points played (docs/ui.md). */
export function Scoreboard({ rows, compact }: { rows: ScoreRowView[]; compact: boolean }) {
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
          <tr
            key={r.seat}
            aria-current={r.current ? 'true' : undefined}
            className={clsx(r.current && 'bg-gold/10', !r.active && 'opacity-40')}
          >
            <td
              className={clsx(
                'rounded-l-lg pl-2',
                compact ? 'py-1' : 'py-2',
                r.current && 'shadow-[inset_2px_0_0_var(--color-gold)]',
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Avatar seat={r.seat} name={r.name} />
                <span className="truncate font-bold">{r.name}</span>
              </span>
            </td>
            <td className="text-center">{r.status && <StatusIcon kind={r.status.icon} label={r.status.label} />}</td>
            <td className="text-center font-bold tabular-nums">{r.tiles}</td>
            <td className="rounded-r-lg pr-2 text-right font-bold tabular-nums text-gold">{r.points}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
