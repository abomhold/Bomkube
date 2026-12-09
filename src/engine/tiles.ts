// Deriving a tile's face from its ID. See docs/engine.md ("Deriving a tile from its ID").

import { normalCount, tileCount } from './config'
import type { Config, TileId } from './types'

/** Rack penalty for a joker at the end of the game. */
export const JOKER_PENALTY = 30

export const isTile = (c: Config, id: unknown): id is TileId =>
  typeof id === 'number' && Number.isInteger(id) && id >= 0 && id < tileCount(c)

export const isJoker = (c: Config, id: TileId): boolean => id >= normalCount(c)

/** Colour index `0..colours-1`. Meaningless for a joker. */
export const colour = (c: Config, id: TileId): number => Math.floor(id / c.maxValue) % c.colours

/** Face value `1..maxValue`. Meaningless for a joker. */
export const value = (c: Config, id: TileId): number => (id % c.maxValue) + 1

/** What a tile left on a rack costs at the end: its face value, or 30 for a joker. */
export const penalty = (c: Config, id: TileId): number => (isJoker(c, id) ? JOKER_PENALTY : value(c, id))

export const rackPenalty = (c: Config, rack: readonly TileId[]): number =>
  rack.reduce((sum, id) => sum + penalty(c, id), 0)

/** A readable face for tests and debugging, e.g. `c2:7` or `J`. */
export const tileLabel = (c: Config, id: TileId): string => (isJoker(c, id) ? 'J' : `c${colour(c, id)}:${value(c, id)}`)

/** The ID of copy `copy` of `value` in `colour`. Handy in tests and bots. */
export const tileId = (c: Config, col: number, val: number, copy = 0): TileId =>
  copy * c.colours * c.maxValue + col * c.maxValue + (val - 1)

/** The ID of joker number `n` (from 0). */
export const jokerId = (c: Config, n = 0): TileId => normalCount(c) + n
