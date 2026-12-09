import clsx from 'clsx'
import { AlertTriangle, Check } from 'lucide-react'

export interface HistoryLine {
  turnNo: number
  text: string
  settled: boolean
  /** "made two different moves for turn 14" */
  warning?: string
}

export interface HistoryPanelProps {
  lines: HistoryLine[]
  viewing?: number | null
  onView?: (turnNo: number | null) => void
}

/** One line per turn, newest first. Tap a line to see the table at that point. */
export function HistoryPanel({ lines, viewing, onView }: HistoryPanelProps) {
  return (
    <ol className="min-h-[120px] flex-1 space-y-1 overflow-y-auto">
      {[...lines].reverse().map((l) => (
        <li key={l.turnNo}>
          <button
            type="button"
            onClick={() => onView?.(viewing === l.turnNo ? null : l.turnNo)}
            className={clsx(
              'flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-line',
              viewing === l.turnNo && 'bg-gold/15',
            )}
          >
            <span className="w-6 shrink-0 text-right text-muted tabular-nums">{l.turnNo}</span>
            <span className="flex-1">
              {l.text}
              {l.warning && (
                <span className="mt-0.5 flex items-center gap-1 text-xs text-danger">
                  <AlertTriangle className="size-3" aria-hidden="true" />
                  {l.warning}
                </span>
              )}
            </span>
            {l.settled && <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-label="Settled" />}
          </button>
        </li>
      ))}
    </ol>
  )
}
