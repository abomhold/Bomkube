// Validating and normalising a single set. See docs/engine.md ("Validating a set").

import { colour, isJoker, value } from './tiles'
import type { Config, TileId } from './types'

/** One way to read a set, with the points it is worth (a joker counts as the tile it stands for). */
export type Reading = { kind: 'group'; value: number; points: number } | { kind: 'run'; start: number; points: number }

/**
 * Reads the tiles as a run in the order given: one colour, consecutive values, jokers holding
 * their positions. Returns null if that reading isn't valid.
 */
export function readRun(c: Config, tiles: readonly TileId[]): Reading | null {
  if (tiles.length < 3 || tiles.length > c.maxValue) return null
  const first = tiles.findIndex((id) => !isJoker(c, id))
  if (first < 0) return null
  const start = value(c, tiles[first]!) - first
  const end = start + tiles.length - 1
  if (start < 1 || end > c.maxValue) return null
  const col = colour(c, tiles[first]!)
  for (let i = first + 1; i < tiles.length; i++) {
    const id = tiles[i]!
    if (isJoker(c, id)) continue
    if (colour(c, id) !== col || value(c, id) !== start + i) return null
  }
  return { kind: 'run', start, points: ((start + end) * tiles.length) / 2 }
}

/** Reads the tiles as a group: one value, no repeated colour, at most `colours` tiles. Order doesn't matter. */
export function readGroup(c: Config, tiles: readonly TileId[]): Reading | null {
  if (tiles.length < 3 || tiles.length > c.colours) return null
  let val = 0
  let seen = 0 // bitmask of colours, colours <= 8
  for (const id of tiles) {
    if (isJoker(c, id)) continue
    const v = value(c, id)
    const bit = 1 << colour(c, id)
    if (val !== 0 && v !== val) return null
    if (seen & bit) return null
    val = v
    seen |= bit
  }
  if (val === 0) return null
  return { kind: 'group', value: val, points: val * tiles.length }
}

const byValueThenId = (c: Config) => (a: TileId, b: TileId) => value(c, a) - value(c, b) || a - b
const byColourThenId = (c: Config) => (a: TileId, b: TileId) => {
  const ca = isJoker(c, a) ? c.colours : colour(c, a)
  const cb = isJoker(c, b) ? c.colours : colour(c, b)
  return ca - cb || a - b
}

export interface CanonicalSet {
  tiles: TileId[]
  /** The best reading's points, used for the opening meld. */
  points: number
}

/**
 * Validates a set and returns its canonical form, or null if it is not a valid set.
 *
 * - Without jokers, a run may be given in any order; it is stored in ascending order.
 * - With jokers, a run must be given in ascending order, because position fixes each joker's value.
 * - If the tiles don't form a run, they are tried as a group, stored sorted by colour then ID
 *   (jokers last).
 * - A set valid both ways (e.g. joker, joker, 7) keeps the run order, and scores the higher reading.
 */
export function canonicalSet(c: Config, tiles: readonly TileId[]): CanonicalSet | null {
  const hasJoker = tiles.some((id) => isJoker(c, id))
  const runOrder = hasJoker ? tiles.slice() : tiles.slice().sort(byValueThenId(c))
  const run = readRun(c, runOrder)
  const group = readGroup(c, tiles)
  if (run) return { tiles: runOrder, points: Math.max(run.points, group?.points ?? 0) }
  if (group) return { tiles: tiles.slice().sort(byColourThenId(c)), points: group.points }
  return null
}

export const isValidSet = (c: Config, tiles: readonly TileId[]): boolean => canonicalSet(c, tiles) !== null
