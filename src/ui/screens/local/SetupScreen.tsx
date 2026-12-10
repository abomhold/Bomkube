// Setting up a local game: who plays (people on this device, or bots) and the opening rule (docs/demo.md, "Setup").
// Presentational: the app keeps the form's state and starts the game.

import { Bot, Play, Plus, User, X } from 'lucide-react'
import { Button } from '../../components/Button'
import { JoinLayout, Title } from '../join/JoinLayout'

export interface SetupSeat {
  name: string
  bot: boolean
}

export function SetupScreen(p: {
  seats: SetupSeat[]
  /** '0' (off), '30' or '50'. */
  openingPoints: number
  maxSeats: number
  /** There is an unfinished game on this device. */
  canContinue: boolean
  /** Why Start refused, if it did. */
  problem?: string | null
  onSeat?: (seat: number, change: Partial<SetupSeat>) => void
  onAdd?: () => void
  onRemove?: (seat: number) => void
  onOpening?: (points: number) => void
  onStart?: () => void
  onContinue?: () => void
}) {
  return (
    <JoinLayout>
      <Title sub="A whole game on this device: play against bots, or pass it round. Playing between devices comes later.">
        Play a game
      </Title>
      {p.canContinue && (
        <Button variant="secondary" size="lg" onClick={p.onContinue}>
          <Play className="size-5" aria-hidden="true" /> Continue game
        </Button>
      )}
      <section className="text-left">
        <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
          Players · {p.seats.length}
        </h2>
        <ul aria-label="Players" className="space-y-2">
          {p.seats.map((s, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: seats are positions; a seat's name is being typed
            <li key={i} className="flex items-center gap-2">
              <input
                aria-label={i === 0 ? 'Your name' : `Player ${i + 1} name`}
                value={s.name}
                maxLength={20}
                onChange={(e) => p.onSeat?.(i, { name: e.target.value })}
                className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-sidebar px-3 text-[15px] text-ink outline-none focus:border-gold"
              />
              {i === 0 ? (
                <span className="w-[136px] text-center text-[13px] font-semibold text-muted">You</span>
              ) : (
                <>
                  <button
                    type="button"
                    aria-label={`Player ${i + 1} is a ${s.bot ? 'bot' : 'person'}. Change`}
                    onClick={() => p.onSeat?.(i, { bot: !s.bot })}
                    className="inline-flex h-11 w-[92px] items-center justify-center gap-1.5 rounded-xl border border-line-strong text-sm font-bold hover:bg-line"
                  >
                    {s.bot ? (
                      <Bot className="size-4" aria-hidden="true" />
                    ) : (
                      <User className="size-4" aria-hidden="true" />
                    )}
                    {s.bot ? 'Bot' : 'Person'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove player ${i + 1}`}
                    disabled={p.seats.length <= 2}
                    onClick={() => p.onRemove?.(i)}
                    className="grid size-9 place-items-center rounded-full text-muted hover:bg-line hover:text-ink disabled:opacity-30"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        <Button variant="ghost" size="sm" className="mt-2" disabled={p.seats.length >= p.maxSeats} onClick={p.onAdd}>
          <Plus className="size-4" aria-hidden="true" /> Add player
        </Button>
      </section>
      <section className="text-left">
        <h2 className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Rules</h2>
        <label className="flex items-center justify-between gap-3 text-sm font-semibold">
          Opening points
          <select
            value={p.openingPoints}
            onChange={(e) => p.onOpening?.(Number(e.target.value))}
            className="h-10 rounded-lg border border-line-strong bg-sidebar px-2 text-sm text-ink outline-none focus:border-gold"
          >
            <option value={0}>Off</option>
            <option value={30}>30</option>
            <option value={50}>50</option>
          </select>
        </label>
      </section>
      {p.problem && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {p.problem}
        </p>
      )}
      <Button variant="primary" size="lg" onClick={p.onStart}>
        {p.canContinue ? 'Start a new game' : 'Start game'}
      </Button>
    </JoinLayout>
  )
}
