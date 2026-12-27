// The result: who won, why, and everyone's score in rank order (docs/ui.md, AC-UI-35 and AC-UI-36).
// Presentational: model/result.ts makes the rows and the sentence.

import clsx from 'clsx'
import { Crown, History, RotateCcw } from 'lucide-react'
import { Avatar } from '../components/Avatar'
import { Button } from '../components/Button'
import type { ScoreLine } from '../model/result'
import { JoinLayout } from './join/JoinLayout'

export function ResultScreen(p: {
  /** The room's code; left out in a local game. */
  room?: string | undefined
  /** "Maya wins", "You win". */
  title: string
  /** "Maya played their last tile". */
  reason: string
  rows: ScoreLine[]
  you: number
  onRematch?: (() => void) | undefined
  onReplay?: (() => void) | undefined
  /** Local games: a way back to setup, in place of Replay. */
  onLeave?: (() => void) | undefined
  /** Online games: Play again in place of Rematch (ui.md, "Playing again"). */
  again?:
    | {
        in: boolean
        /** "Maya and Sam are in · waiting for Ana". */
        line: string
        startWith: number | null
        onPlayAgain?: (() => void) | undefined
        onStartWith?: (() => void) | undefined
        onLobby?: (() => void) | undefined
      }
    | undefined
}) {
  return (
    <JoinLayout room={p.room}>
      <div className="space-y-2">
        <Crown className="mx-auto size-10 text-gold" aria-hidden="true" />
        <h1 className="text-[32px] leading-tight font-extrabold">{p.title}</h1>
        <p className="text-[15px] text-muted">{p.reason}</p>
      </div>
      <table aria-label="Scores" className="w-full border-separate border-spacing-y-1.5 text-left">
        <tbody>
          {p.rows.map((r, i) => (
            <tr key={r.seat} className={clsx(r.winner ? 'bg-gold/10' : 'bg-sidebar')}>
              <td className="w-8 rounded-l-xl py-2.5 pl-3 text-sm font-bold tabular-nums text-muted">{i + 1}</td>
              <td className="py-2.5">
                <span className="flex items-center gap-2 font-bold">
                  <Avatar seat={r.seat} name={r.name} />
                  {r.seat === p.you && r.name !== 'You' ? `${r.name} (you)` : r.name}
                </span>
              </td>
              <td
                className={clsx(
                  'rounded-r-xl py-2.5 pr-3 text-right text-lg font-extrabold tabular-nums',
                  r.winner ? 'text-gold' : 'text-ink',
                )}
              >
                {r.text}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {p.again ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Button variant="primary" disabled={p.again.in} onClick={p.again.onPlayAgain}>
              <RotateCcw className="size-4" aria-hidden="true" /> {p.again.in ? "You're in" : 'Play again'}
            </Button>
            <Button variant="outline" onClick={p.again.onLobby}>
              Back to lobby
            </Button>
          </div>
          <p role="status" className="text-sm text-muted">
            {p.again.line}
          </p>
          {p.again.startWith !== null && (
            <Button variant="secondary" className="w-full" onClick={p.again.onStartWith}>
              Start with {p.again.startWith}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Button variant="primary" onClick={p.onRematch}>
            <RotateCcw className="size-4" aria-hidden="true" /> Rematch
          </Button>
          {p.onLeave ? (
            <Button variant="outline" onClick={p.onLeave}>
              New game
            </Button>
          ) : (
            <Button variant="outline" onClick={p.onReplay}>
              <History className="size-4" aria-hidden="true" /> Replay
            </Button>
          )}
        </div>
      )}
    </JoinLayout>
  )
}
