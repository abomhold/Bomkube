// A simple, deterministic legal-move finder. Used by the property tests and, later, the
// network simulator. It plays badly on purpose: it only melds sets it can see in its own rack
// and lays single tiles off onto the ends of table sets.

import { seatOnTurn } from './apply'
import { canonicalSet } from './sets'
import { colour, isJoker, value } from './tiles'
import type { Config, GameState, Move, TileId } from './types'

/** Disjoint sets the rack can form on its own: runs first, then groups, then jokers to fill. */
export function findRackSets(c: Config, rack: readonly TileId[]): TileId[][] {
  const used = new Set<TileId>()
  const sets: TileId[][] = []
  const free = () => rack.filter((id) => !used.has(id) && !isJoker(c, id))

  // Runs: per colour, the longest stretches of consecutive values (one copy each).
  for (let col = 0; col < c.colours; col++) {
    const byValue = new Map<number, TileId>()
    for (const id of free()) if (colour(c, id) === col && !byValue.has(value(c, id))) byValue.set(value(c, id), id)
    let stretch: TileId[] = []
    for (let v = 1; v <= c.maxValue + 1; v++) {
      const id = byValue.get(v)
      if (id !== undefined) {
        stretch.push(id)
        continue
      }
      if (stretch.length >= 3) sets.push(stretch)
      stretch = []
    }
  }
  for (const set of sets) for (const id of set) used.add(id)

  // Groups: per value, one tile of each colour.
  for (let v = 1; v <= c.maxValue; v++) {
    const byColour = new Map<number, TileId>()
    for (const id of free()) if (value(c, id) === v && !byColour.has(colour(c, id))) byColour.set(colour(c, id), id)
    if (byColour.size >= 3) {
      const group = [...byColour.values()]
      sets.push(group)
      for (const id of group) used.add(id)
    }
  }

  // Jokers: complete a pair of same-colour neighbours into a run, else extend a run upwards.
  for (const joker of rack.filter((id) => isJoker(c, id))) {
    const rest = free()
    let placed = false
    for (const a of rest) {
      const b = rest.find((id) => colour(c, id) === colour(c, a) && value(c, id) === value(c, a) + 1)
      if (b === undefined) continue
      const set = value(c, b) < c.maxValue ? [a, b, joker] : [joker, a, b]
      sets.push(set)
      used.add(a).add(b).add(joker)
      placed = true
      break
    }
    if (placed) continue
    const run = sets.find((s) => canonicalSet(c, [...s, joker]))
    if (run) {
      run.push(joker)
      used.add(joker)
    }
  }
  return sets.filter((s) => canonicalSet(c, s) !== null)
}

const points = (c: Config, sets: TileId[][]): number => sets.reduce((sum, s) => sum + canonicalSet(c, s)!.points, 0)

/** The bot's move for the seat on turn: a play if it can find one, otherwise a draw. */
export function botMove(s: GameState): Move {
  const c = s.config
  const seat = seatOnTurn(s)
  const rack = s.racks[seat]!
  const melds = findRackSets(c, rack)

  if (!s.opened[seat]) {
    if (melds.length > 0 && points(c, melds) >= c.openingPoints) return { type: 'play', table: [...s.table, ...melds] }
    return { type: 'draw' }
  }

  const table = [...s.table.map((set) => set.slice()), ...melds]
  const used = new Set(melds.flat())
  for (const id of rack) {
    if (used.has(id)) continue
    for (let i = 0; i < table.length; i++) {
      const set = table[i]!
      const extended = [
        [...set, id],
        [id, ...set],
      ].find((t) => canonicalSet(c, t))
      if (!extended) continue
      table[i] = extended
      used.add(id)
      break
    }
  }
  return used.size > 0 ? { type: 'play', table } : { type: 'draw' }
}
