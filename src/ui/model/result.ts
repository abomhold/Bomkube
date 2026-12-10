// The result screen's numbers and words (docs/ui.md, "Design pass 2", criteria 11 and 12). Pure.

import type { GameResult, Seat } from '../contract'

export interface ScoreLine {
  seat: Seat
  name: string
  score: number
  /** Signed for display: "+57", "−40", "0". */
  text: string
  winner: boolean
}

function signed(n: number): string {
  if (n > 0) return `+${n}`
  if (n < 0) return `−${-n}`
  return '0'
}

/** Final scores, highest first. Ties keep seat order. */
export function rankScores(result: GameResult, nameOf: (seat: Seat) => string): ScoreLine[] {
  return result.scores
    .map((score, seat) => ({ seat, name: nameOf(seat), score, text: signed(score), winner: seat === result.winner }))
    .sort((a, b) => b.score - a.score || a.seat - b.seat)
}

/** Why the game ended, in a sentence without a full stop. */
export function reasonText(reason: GameResult['reason'], winner: string): string {
  switch (reason) {
    case 'out':
      return `${winner} played their last tile`
    case 'stalemate':
      return `Nobody could move. ${winner} had the lowest rack`
    case 'last-standing':
      return 'Everyone else left'
  }
}
