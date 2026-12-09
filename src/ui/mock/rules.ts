// A stand-in for the engine's set and play checks, so the UI can mark sets as they're built.
// Follows docs/engine.md ("Validating a set", "Opening meld") closely enough for a demo.
// Replace with the engine's functions once src/engine exists; the UI only sees the Rules interface.

import type { Deck, PlayCheck, Rules, SetCheck, TileId } from '../contract'
import { tileFace } from '../model/tiles'

export function checkSet(deck: Deck, tiles: TileId[]): SetCheck {
  const faces = tiles.map((id) => tileFace(deck, id))
  const real = faces.filter((f) => !f.joker)
  if (tiles.length < 3 || real.length === 0) return invalid
  const group = groupPoints(deck, faces)
  const run = runPoints(deck, faces)
  if (group === null && run === null) return invalid
  if (run !== null && (group === null || run >= group)) return { kind: 'run', points: run }
  return { kind: 'group', points: group! }
}

const invalid: SetCheck = { kind: 'invalid', points: 0 }

function groupPoints(deck: Deck, faces: ReturnType<typeof tileFace>[]): number | null {
  if (faces.length > deck.colours) return null
  const real = faces.flatMap((f) => (f.joker ? [] : [f]))
  const value = real[0]!.value
  if (real.some((f) => f.value !== value)) return null
  if (new Set(real.map((f) => f.colour)).size !== real.length) return null
  return value * faces.length
}

function runPoints(deck: Deck, faces: ReturnType<typeof tileFace>[]): number | null {
  const j = faces.findIndex((f) => !f.joker)
  const first = faces[j]!
  if (first.joker) return null
  const start = first.value - j
  if (start < 1 || start + faces.length - 1 > deck.maxValue) return null
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i]!
    if (!f.joker && (f.colour !== first.colour || f.value !== start + i)) return null
  }
  return faces.length * start + (faces.length * (faces.length - 1)) / 2
}

export function checkPlay(input: Parameters<Rules['checkPlay']>[0]): PlayCheck {
  const { deck, oldTable, newTable, opened, openingPoints } = input
  const before = new Set(oldTable.flat())
  const added = newTable.flat().filter((id) => !before.has(id))
  if (added.length === 0) return { ok: false, code: 'no-tiles', reason: 'Place at least one tile' }
  if (newTable.some((s) => checkSet(deck, s).kind === 'invalid'))
    return { ok: false, code: 'invalid-sets', reason: 'Fix the sets marked red' }
  if (!opened) {
    const old = new Set(oldTable.map((s) => s.join(',')))
    const newSets = newTable.filter((s) => !old.has(s.join(',')))
    if (newSets.some((s) => s.some((id) => before.has(id))))
      return { ok: false, code: 'opening-table', reason: "You can't use table tiles until you've opened" }
    const points = newSets.reduce((sum, s) => sum + checkSet(deck, s).points, 0)
    if (points < openingPoints)
      return { ok: false, code: 'opening-points', reason: `Opening needs ${openingPoints} points` }
  }
  return { ok: true }
}

export const mockRules: Rules = { checkSet, checkPlay }
