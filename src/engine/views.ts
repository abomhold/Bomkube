// What the UI renders from. See docs/engine.md ("Views").

import { poolSize, seatOnTurn } from './apply'
import type { GameState, Result, Seat, TileId } from './types'

export interface PublicView {
  table: TileId[][]
  /** By seat. */
  rackCounts: number[]
  poolSize: number
  order: Seat[]
  /** By seat. */
  active: boolean[]
  /** By seat. */
  opened: boolean[]
  /** The seat on turn. */
  turnSeat: Seat
  turnNo: number
  result?: Result
}

export interface PlayerView extends PublicView {
  seat: Seat
  rack: TileId[]
}

export function publicView(s: GameState): PublicView {
  const view: PublicView = {
    table: s.table,
    rackCounts: s.racks.map((r) => r.length),
    poolSize: poolSize(s),
    order: s.order,
    active: s.active,
    opened: s.opened,
    turnSeat: seatOnTurn(s),
    turnNo: s.turnNo,
  }
  if (s.result) view.result = s.result
  return view
}

export function playerView(s: GameState, seat: Seat): PlayerView {
  const rack = s.racks[seat]
  if (!rack) throw new RangeError(`not a seat: ${seat}`)
  return { ...publicView(s), seat, rack }
}
