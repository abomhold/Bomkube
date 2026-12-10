// Validating a `play` move. See docs/engine.md ("Validating a play").

import { checkStrictJoker } from './jokers'
import { canonicalTable, tilesKey } from './table'
import { isTile } from './tiles'
import { type Config, fail, type Outcome, ok, type TileId } from './types'

export interface PlayInput {
  config: Config
  /** The canonical table before the move. */
  table: readonly (readonly TileId[])[]
  /** The rack of the player on turn. */
  rack: readonly TileId[]
  /** Whether that player has made the opening meld. */
  opened: boolean
}

export interface PlayOutput {
  /** The canonical table after the move. */
  table: TileId[][]
  /** The player's rack after the move, sorted by ID. */
  rack: TileId[]
  /** Tiles moved from the rack to the table, sorted by ID. */
  added: TileId[]
}

/** Checks a proposed table against the rules and derives the new rack. Never throws on bad input. */
export function validatePlay(input: PlayInput, proposed: unknown): Outcome<PlayOutput> {
  const { config: c, table: oldTable, rack, opened } = input

  // Shape: an array of arrays of known tile IDs.
  if (!Array.isArray(proposed)) return fail('bad-move', 'table must be an array of sets')
  const sets: TileId[][] = []
  for (const set of proposed) {
    if (!Array.isArray(set)) return fail('bad-move', 'each set must be an array of tile IDs')
    for (const id of set) if (!isTile(c, id)) return fail('unknown-tile', `not a tile ID: ${String(id)}`)
    sets.push(set.slice() as TileId[])
  }

  // 1. Tiles are conserved.
  const onNew = new Set<TileId>()
  for (const set of sets) {
    for (const id of set) {
      if (onNew.has(id)) return fail('duplicate-tile', `tile ${id} appears twice`)
      onNew.add(id)
    }
  }
  const onOld = new Set<TileId>()
  for (const set of oldTable) {
    for (const id of set) {
      if (!onNew.has(id)) return fail('table-tile-removed', `tile ${id} left the table`)
      onOld.add(id)
    }
  }
  const inRack = new Set(rack)
  const added: TileId[] = []
  for (const id of onNew) {
    if (onOld.has(id)) continue
    if (!inRack.has(id)) return fail('not-in-rack', `tile ${id} is not in the player's rack`)
    added.push(id)
  }
  if (added.length === 0) return fail('nothing-played', 'a play must add at least one tile from the rack')
  added.sort((a, b) => a - b)

  // 2. Every set is valid.
  const canon = canonicalTable(c, sets)
  if ('invalid' in canon) return fail('invalid-set', `set ${canon.invalid} is not a valid group or run`)

  // 3. Opening meld: old sets untouched, new sets worth enough.
  // Sets are compared as sets of IDs (unique on a table), so a joker set re-sent with its jokers
  // in another position still counts as the same, untouched set.
  // openingPoints 0 turns the opening rule off: every player may rearrange the table from their first play.
  if (!opened && c.openingPoints > 0) {
    const newKeys = new Set(canon.table.map(tilesKey))
    const oldKeys = new Set(oldTable.map(tilesKey))
    for (const key of oldKeys) {
      if (!newKeys.has(key))
        return fail('opening-touches-table', 'the opening meld cannot change sets already on the table')
    }
    let points = 0
    canon.table.forEach((set, i) => {
      if (!oldKeys.has(tilesKey(set))) points += canon.points[i]!
    })
    if (points < c.openingPoints) {
      return fail('opening-too-low', `opening meld is worth ${points}, needs ${c.openingPoints}`)
    }
  }

  // 4. Strict joker rule, if on.
  if (c.strictJoker) {
    const jokers = checkStrictJoker(c, oldTable, canon.table, added)
    if (!jokers.ok) return jokers
  }

  const addedSet = new Set(added)
  return ok({ table: canon.table, rack: rack.filter((id) => !addedSet.has(id)), added })
}
