// End-of-game scoring. See docs/engine.md ("End of game and scoring").

import { rackPenalty } from './tiles'
import type { GameState, Result, Seat } from './types'

const activeSeats = (s: GameState): Seat[] => s.order.filter((seat) => s.active[seat])

/** A player went out. Each other active seat loses its rack total (joker 30); the winner gains the sum. */
export function scoreOut(s: GameState, winner: Seat): Result {
  const scores: number[] = Array(s.racks.length).fill(0)
  let sum = 0
  for (const seat of activeSeats(s)) {
    if (seat === winner) continue
    const p = rackPenalty(s.config, s.racks[seat]!)
    scores[seat] = -p
    sum += p
  }
  scores[winner] = sum
  return { reason: 'out', winner, scores }
}

/**
 * The pool is empty and every active player passed in a row. The lowest rack total wins; a tie goes
 * to the seat earliest in turn order. Each loser pays the difference to the winner.
 */
export function scoreStalemate(s: GameState): Result {
  const seats = activeSeats(s)
  const totals = new Map(seats.map((seat) => [seat, rackPenalty(s.config, s.racks[seat]!)]))
  let winner = seats[0]!
  for (const seat of seats) if (totals.get(seat)! < totals.get(winner)!) winner = seat
  const best = totals.get(winner)!
  const scores: number[] = Array(s.racks.length).fill(0)
  let sum = 0
  for (const seat of seats) {
    if (seat === winner) continue
    const d = totals.get(seat)! - best
    scores[seat] = 0 - d // not -d, which is -0 on a tie
    sum += d
  }
  scores[winner] = sum
  return { reason: 'stalemate', winner, scores }
}

/** Everyone else dropped. The rules don't say how to score this, so nobody scores. */
export function scoreLastStanding(s: GameState, winner: Seat): Result {
  return { reason: 'last-standing', winner, scores: Array(s.racks.length).fill(0) }
}
