import clsx from 'clsx'
import { AlertTriangle, Check } from 'lucide-react'
import type { HistoryRow } from '../model/scoreboard'
import { Avatar } from './Avatar'
import { ActionIcon, LabelledIcon } from './icons'

export interface HistoryTableProps {
  rows: Array<HistoryRow & { name: string }>
  viewing?: number | null
  onView?: (turnNo: number | null) => void
}

const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)

/** One row per turn, newest first: number, player, action icon, tile change, points, settled. Tap to look back. */
export function HistoryTable({ rows, viewing, onView }: HistoryTableProps) {
  return (
    <div className="min-h-[120px] flex-1 overflow-y-auto">
      <table aria-label="History" className="w-full text-sm tabular-nums max-lg:mx-auto max-lg:max-w-md">
        <tbody>
          {[...rows].reverse().map((r) => (
            <tr
              key={r.turnNo}
              onClick={() => onView?.(viewing === r.turnNo ? null : r.turnNo)}
              className={clsx('cursor-pointer hover:bg-line', viewing === r.turnNo && 'bg-gold/15')}
            >
              <td className="w-7 py-1 max-lg:py-2 pr-1 text-right text-muted">
                <button
                  type="button"
                  aria-label={`Show the table after turn ${r.turnNo}`}
                  className="w-full text-right"
                >
                  {r.turnNo}
                </button>
              </td>
              <td className="w-6 py-1 max-lg:py-2">
                <Avatar seat={r.seat} name={r.name} size="sm" />
              </td>
              <td className="w-6 py-1 max-lg:py-2">
                <ActionIcon kind={r.icon} label={r.label} />
              </td>
              <td className="w-9 py-1 max-lg:py-2 text-right text-muted">{r.tiles === null ? '' : signed(r.tiles)}</td>
              <td className="w-10 py-1 max-lg:py-2 text-right font-bold text-gold">
                {r.points === null ? '' : signed(r.points)}
              </td>
              <td className="w-6 py-1 max-lg:py-2 text-right">
                {r.conflict ? (
                  <LabelledIcon
                    Icon={AlertTriangle}
                    label={`${r.name} made two different moves for turn ${r.turnNo}`}
                    className="text-danger"
                  />
                ) : (
                  r.settled && <LabelledIcon Icon={Check} label="Settled" className="text-emerald-400" />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
