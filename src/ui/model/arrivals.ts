// Which tiles have just arrived on the table (docs/ui.md, "Design pass 2", criterion 3). Pure.

import type { TileId } from '../contract'

/**
 * Compares the tiles on the table before and after a change. Returns null when the same tiles are there in the
 * same places (nothing to do), otherwise the tiles that were not on the table before. A tile moved from one set
 * to another has not arrived, so a rearrangement returns an empty set.
 */
export function arrivals(before: readonly TileId[], after: readonly TileId[]): ReadonlySet<TileId> | null {
  if (before.length === after.length && before.every((id, i) => id === after[i])) return null
  const was = new Set(before)
  return new Set(after.filter((id) => !was.has(id)))
}
