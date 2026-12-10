// Layout decisions that depend on counts (docs/ui.md, "Scaling to 10 players"). Pure.

import type { PlayerInfo, Seat } from '../contract'

export interface TileSize {
  w: number
  h: number
  font: number
}

export const TILE_SIZES: readonly TileSize[] = [
  { w: 46, h: 64, font: 27 },
  { w: 38, h: 54, font: 22 },
  { w: 32, h: 46, font: 19 },
]

/** Tiles shrink in steps as the table fills; past the last step the table scrolls. */
export function tileSizeFor(tilesOnTable: number): TileSize {
  if (tilesOnTable <= 40) return TILE_SIZES[0]!
  if (tilesOnTable <= 90) return TILE_SIZES[1]!
  return TILE_SIZES[2]!
}

/** Compact rows from 7 players. */
export const compactPlayers = (count: number) => count >= 7

/**
 * Players list order. Up to 6 players: turn order. From 7: the current player and whoever
 * is next are pinned at the top, then the rest in turn order after them.
 */
export function orderPlayers(players: PlayerInfo[], order: Seat[], turnSeat: Seat): PlayerInfo[] {
  const bySeat = new Map(players.map((p) => [p.seat, p]))
  const inOrder = order.map((s) => bySeat.get(s)).filter((p): p is PlayerInfo => p !== undefined)
  if (!compactPlayers(inOrder.length)) return inOrder
  const at = inOrder.findIndex((p) => p.seat === turnSeat)
  if (at < 0) return inOrder
  return [...inOrder.slice(at), ...inOrder.slice(0, at)]
}

/** The next active seat after `seat` in turn order. */
export function nextSeat(players: PlayerInfo[], order: Seat[], seat: Seat): Seat {
  const active = new Set(players.filter((p) => p.active).map((p) => p.seat))
  const at = order.indexOf(seat)
  for (let i = 1; i <= order.length; i++) {
    const s = order[(at + i) % order.length]!
    if (active.has(s)) return s
  }
  return seat
}
