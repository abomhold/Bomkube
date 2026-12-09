// Helpers shared by the engine's tests. Not part of the public API.

import { defaultConfig } from './config'
import { jokerId, tileId } from './tiles'
import type { Config, GameState, TileId } from './types'

export const C4: Config = defaultConfig(4)

/** Colour indices by name, for readable tests. */
export const R = 0
export const B = 1
export const O = 2
export const K = 3

/** `t(R, 7)` is the first red 7; `t(R, 7, 1)` the second copy. */
export const t = (col: number, val: number, copy = 0, c: Config = C4): TileId => tileId(c, col, val, copy)
export const J0 = jokerId(C4, 0)
export const J1 = jokerId(C4, 1)

/** A hand-built state with seat 0 on turn, for move tests. Unlisted tiles go to the pool. */
export function stateWith(opts: {
  racks: TileId[][]
  table?: TileId[][]
  opened?: boolean[]
  pool?: TileId[]
  config?: Config
}): GameState {
  const seats = opts.racks.length
  return {
    config: opts.config ?? C4,
    order: Array.from({ length: seats }, (_, i) => i),
    active: Array(seats).fill(true),
    pool: opts.pool ?? [],
    poolPos: 0,
    racks: opts.racks.map((r) => r.slice().sort((a, b) => a - b)),
    table: opts.table ?? [],
    turnNo: 0,
    turn: 0,
    opened: opts.opened ?? Array(seats).fill(false),
    passes: 0,
  }
}

/** Every tile the state accounts for: racks, table and the undrawn pool. */
export const accountedTiles = (s: GameState): TileId[] =>
  [...s.racks.flat(), ...s.table.flat(), ...s.pool.slice(s.poolPos)].sort((a, b) => a - b)
