// Normalising a whole table. Two tables that mean the same thing come out identical.

import { canonicalSet } from './sets'
import type { Config, TileId } from './types'

/** Lexicographic order on tile arrays, used to sort the sets on a table. */
export function compareSets(a: readonly TileId[], b: readonly TileId[]): number {
  const n = Math.min(a.length, b.length)
  for (let i = 0; i < n; i++) {
    const d = a[i]! - b[i]!
    if (d !== 0) return d
  }
  return a.length - b.length
}

/** A string that is equal for two sets exactly when they hold the same tiles in the same order. */
export const setKey = (set: readonly TileId[]): string => set.join(',')

/** A string that is equal for two sets exactly when they hold the same tiles, in any order. */
export const tilesKey = (set: readonly TileId[]): string =>
  set
    .slice()
    .sort((a, b) => a - b)
    .join(',')

export interface CanonicalTable {
  table: TileId[][]
  /** Points of each set in `table`, same order. */
  points: number[]
}

/**
 * Canonicalises every set and sorts the sets. Returns the index (in the input) of the first
 * invalid set if there is one. Doesn't check tile IDs or duplicates; `play.ts` does that first.
 */
export function canonicalTable(c: Config, sets: readonly (readonly TileId[])[]): CanonicalTable | { invalid: number } {
  const out: { tiles: TileId[]; points: number }[] = []
  for (let i = 0; i < sets.length; i++) {
    const set = canonicalSet(c, sets[i]!)
    if (!set) return { invalid: i }
    out.push(set)
  }
  out.sort((a, b) => compareSets(a.tiles, b.tiles))
  return { table: out.map((s) => s.tiles), points: out.map((s) => s.points) }
}
