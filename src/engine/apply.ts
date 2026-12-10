// Applying one move to a state. See docs/engine.md ("Moves").
//
// States are never mutated: every move returns a new state that shares unchanged arrays with the old one.

import { validatePlay } from './play'
import { scoreLastStanding, scoreOut, scoreStalemate } from './scoring'
import { fail, type GameState, type Move, type Outcome, ok, type Seat } from './types'

/** The seat whose turn it is. */
export const seatOnTurn = (s: GameState): Seat => s.order[s.turn]!

export const activeCount = (s: GameState): number => s.active.filter(Boolean).length

export const poolSize = (s: GameState): number => s.pool.length - s.poolPos

/** Index into `order` of the next active seat after `from`. */
function nextTurn(s: GameState, from: number): number {
  const n = s.order.length
  for (let step = 1; step <= n; step++) {
    const i = (from + step) % n
    if (s.active[s.order[i]!]) return i
  }
  return from
}

/** Ends the game if the pool is empty and every active seat passed in a row. */
function checkStalemate(s: GameState): GameState {
  if (poolSize(s) > 0 || s.passes < activeCount(s)) return s
  return { ...s, result: scoreStalemate(s) }
}

/** The player on turn draws up to `n` tiles. Drawing none (empty pool) is a pass. */
function draw(s: GameState, n: number): GameState {
  const seat = seatOnTurn(s)
  const take = Math.min(n, poolSize(s))
  const drawn = s.pool.slice(s.poolPos, s.poolPos + take)
  const racks = s.racks.slice()
  racks[seat] = [...s.racks[seat]!, ...drawn].sort((a, b) => a - b)
  const next: GameState = {
    ...s,
    racks,
    poolPos: s.poolPos + take,
    passes: take === 0 ? s.passes + 1 : 0,
    turnNo: s.turnNo + 1,
    turn: nextTurn(s, s.turn),
  }
  return checkStalemate(next)
}

function play(s: GameState, table: unknown): Outcome<GameState> {
  const seat = seatOnTurn(s)
  const checked = validatePlay(
    { config: s.config, table: s.table, rack: s.racks[seat]!, opened: s.opened[seat]! },
    table,
  )
  if (!checked.ok) return checked
  const racks = s.racks.slice()
  racks[seat] = checked.value.rack
  const opened = s.opened.slice()
  opened[seat] = true
  const next: GameState = {
    ...s,
    table: checked.value.table,
    racks,
    opened,
    passes: 0,
    turnNo: s.turnNo + 1,
    turn: nextTurn(s, s.turn),
  }
  if (checked.value.rack.length === 0) return ok({ ...next, result: scoreOut(next, seat) })
  return ok(next)
}

function drop(s: GameState, seat: unknown): Outcome<GameState> {
  if (typeof seat !== 'number' || !Number.isInteger(seat) || seat < 0 || seat >= s.racks.length) {
    return fail('bad-seat', `not a seat: ${String(seat)}`)
  }
  if (!s.active[seat]) return fail('seat-inactive', `seat ${seat} has already dropped`)
  const active = s.active.slice()
  active[seat] = false
  const racks = s.racks.slice()
  racks[seat] = []
  const next: GameState = {
    ...s,
    active,
    racks,
    pool: [...s.pool, ...s.racks[seat]!],
    turnNo: s.turnNo + 1,
  }
  // If the dropped seat was on turn, the turn passes on; otherwise it stays where it is.
  if (seatOnTurn(s) === seat) next.turn = nextTurn(next, s.turn)
  if (activeCount(next) === 1) return ok({ ...next, result: scoreLastStanding(next, seatOnTurn(next)) })
  return ok(checkStalemate(next))
}

/**
 * Applies a move by the seat on turn (or, for `drop`, by the network layer on behalf of `seat`).
 * Returns the new state, or an error and leaves the old state as it was. Safe on untrusted input.
 */
export function apply(s: GameState, move: Move): Outcome<GameState> {
  if (s.result) return fail('game-over', 'the game has ended')
  if (typeof move !== 'object' || move === null) return fail('bad-move', 'move must be an object')
  switch (move.type) {
    case 'play':
      return play(s, move.table)
    case 'draw':
      return ok(draw(s, 1))
    case 'skip':
      return ok(draw(s, s.config.timeoutDraw))
    case 'drop':
      return drop(s, move.seat)
    default:
      return fail('bad-move', `unknown move type: ${String((move as { type?: unknown }).type)}`)
  }
}
