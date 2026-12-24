// Decoding tile ids into what a tile looks like. Pure.

import type { Deck, TileId } from '../contract'

/** Colour names by engine colour index. Four-colour decks use the first four. */
export const COLOUR_NAMES = ['blue', 'orange', 'red', 'black', 'green', 'purple'] as const
export type ColourName = (typeof COLOUR_NAMES)[number]

export type TileFace = { id: TileId; joker: true } | { id: TileId; joker: false; colour: ColourName; value: number }

export function normalCount(deck: Deck): number {
  return deck.colours * deck.maxValue * deck.copies
}

export function tileFace(deck: Deck, id: TileId): TileFace {
  if (id >= normalCount(deck)) return { id, joker: true }
  const colour = COLOUR_NAMES[Math.floor(id / deck.maxValue) % deck.colours]!
  return { id, joker: false, colour, value: (id % deck.maxValue) + 1 }
}

/** The id of a numbered tile. `copy` picks between identical tiles (0-based). */
export function tileId(deck: Deck, colour: ColourName, value: number, copy = 0): TileId {
  const c = COLOUR_NAMES.indexOf(colour)
  if (c < 0 || c >= deck.colours) throw new Error(`colour ${colour} not in a ${deck.colours}-colour deck`)
  if (value < 1 || value > deck.maxValue) throw new Error(`value ${value} out of range`)
  if (copy < 0 || copy >= deck.copies) throw new Error(`copy ${copy} out of range`)
  return copy * deck.colours * deck.maxValue + c * deck.maxValue + (value - 1)
}

export function jokerId(deck: Deck, n = 0): TileId {
  if (n < 0 || n >= deck.jokers) throw new Error(`joker ${n} out of range`)
  return normalCount(deck) + n
}

/** The orders the rack can be kept in. */
export type SortBy = 'value' | 'colour'

/** Sort for the "777" button: by value, then colour. Jokers last. */
export function sortByValue(deck: Deck, ids: TileId[]): TileId[] {
  return [...ids].sort((a, b) => sortKey(deck, a, 'value') - sortKey(deck, b, 'value'))
}

/** Sort for the "789" button: by colour, then value. Jokers last. */
export function sortByColour(deck: Deck, ids: TileId[]): TileId[] {
  return [...ids].sort((a, b) => sortKey(deck, a, 'colour') - sortKey(deck, b, 'colour'))
}

function sortKey(deck: Deck, id: TileId, by: 'value' | 'colour'): number {
  const f = tileFace(deck, id)
  if (f.joker) return 1e6 + id
  const c = COLOUR_NAMES.indexOf(f.colour)
  const major = by === 'value' ? f.value * 10 + c : c * 100 + f.value
  return major * 1000 + id
}
