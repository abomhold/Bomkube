// Everything the game screen shows that is computed from the snapshot plus the player's
// arrangement. Pure, so the screen component stays a thin mapping from this to props.

import type { GameSnapshot, PlayCheck, Rules, SetCheck, TileId } from '../contract'
import { type Arrangement, changedSets, isDirty, placedThisTurn } from './arrangement'

export interface SetView {
  tiles: TileId[]
  check: SetCheck
  /** Built or changed this turn: dashed gold outline. */
  changed: boolean
}

export interface Derived {
  yourTurn: boolean
  opened: boolean
  sets: SetView[]
  placed: Set<TileId>
  /** Points of the new sets this turn, for the opening line. */
  thisTurn: number
  dirty: boolean
  /** Whether Done would be accepted, and why not. */
  play: PlayCheck
}

export function derive(snap: GameSnapshot, arr: Arrangement, rules: Rules): Derived {
  const yourTurn = snap.turn.seat === snap.you && !snap.sending
  const opened = snap.players.find((p) => p.seat === snap.you)?.opened ?? true
  const changed = changedSets(arr)
  const sets = arr.table.map((tiles, i) => ({ tiles, check: rules.checkSet(snap.deck, tiles), changed: changed[i]! }))
  const thisTurn = sets.filter((s) => s.changed).reduce((sum, s) => sum + s.check.points, 0)
  const dirty = isDirty(arr)
  const play: PlayCheck = !yourTurn
    ? { ok: false, code: 'not-your-turn', reason: 'Not your turn' }
    : rules.checkPlay({
        deck: snap.deck,
        oldTable: arr.base.table,
        newTable: arr.table,
        opened,
        openingPoints: snap.openingPoints,
      })
  return { yourTurn, opened, sets, placed: placedThisTurn(arr), thisTurn, dirty, play }
}
