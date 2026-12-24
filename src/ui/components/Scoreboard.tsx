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
 * `slim` is the phone column: the status is a badge on the avatar and there is no points column (AC-UI-9).
 */
export function Scoreboard({ rows, compact, slim }: { rows: ScoreRowView[]; compact: boolean; slim?: boolean }) {
  const [open, setOpen] = useState<number | null>(null)
  return (
    <table
      aria-label="Scoreboard"
      className={clsx('w-full border-separate border-spacing-y-1 text-sm', slim && 'table-fixed')}
    >
      {slim && (
        <colgroup>
          <col />
          <col className="w-7" />
        </colgroup>
      )}
      <thead className={clsx(slim && 'sr-only')}>
        <tr className="text-muted">
          <th className="pb-1 pl-2 text-left text-[11px] font-bold uppercase tracking-[0.14em]">Players</th>
          {!slim && <th aria-label="Status" className="w-6" />}
          <th aria-label="Tiles left" title="Tiles left" className="w-9 pb-1">
            <Layers className="mx-auto size-4" aria-hidden="true" />
          </th>
          {!slim && (
            <th aria-label="Points" title="Points played" className="w-10 pb-1">
              <Star className="mx-auto size-4" aria-hidden="true" />
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <Fragment key={r.seat}>
            {/* A tap anywhere on the row counts. Keyboards use the name, a button whose click bubbles up to here. */}
            <tr
              aria-current={r.current ? 'true' : undefined}
              onClick={() => setOpen(open === r.seat ? null : r.seat)}
              className={clsx('cursor-pointer', r.current && 'bg-gold/10', !r.active && 'opacity-40')}
            >
              <td
                className={clsx(
                  'rounded-l-lg',
                  slim ? 'pl-1' : 'pl-2',
                  compact ? 'py-1' : 'py-2',
                  r.current && 'shadow-[inset_2px_0_0_var(--color-gold)]',
                )}
              >
                <button
                  type="button"
                  aria-expanded={open === r.seat}
                  className="flex w-full min-w-0 items-center gap-[5px] rounded-md text-left focus-visible:outline-2 focus-visible:outline-gold"
                >
                  <span className="relative shrink-0">
                    <Avatar seat={r.seat} name={r.name} />
                    {slim && r.status && (
                      <span className="absolute -right-1 -bottom-1 rounded-full bg-page p-0.5 leading-none [&_svg]:size-3">
                        <StatusIcon kind={r.status.icon} label={r.status.label} />
                      </span>
                    )}
                  </span>
                  <span className={clsx('truncate font-bold', slim && 'text-xs tracking-tight')}>{r.name}</span>
                </button>
              </td>
              {!slim && (
                <td className="text-center">
                  {r.status && <StatusIcon kind={r.status.icon} label={r.status.label} />}
                </td>
              )}
              <td
                className={clsx(
                  'font-extrabold leading-none tabular-nums',
                  slim ? 'rounded-r-lg pr-1 text-right text-base' : 'text-center text-lg',
                )}
              >
                {r.tiles}
              </td>
              {!slim && (
                <td className="rounded-r-lg pr-2 text-right text-xs font-bold tabular-nums text-gold/80">{r.points}</td>
              )}
            </tr>
            {open === r.seat && (
              <tr>
                <td colSpan={slim ? 2 : 4} className="px-2 pb-1 text-xs leading-snug text-muted">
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
