// The player's uncommitted arrangement during a turn: where their tiles are, what's
// selected, and an undo stack. Pure reducer functions; the store wraps them.
//
// Rules enforced here are only about ownership: tiles that were on the table at the
// start of the turn can be moved between sets but never back to the rack. Whether the
// result is a legal play is the Rules' job (contract.ts).

import type { TileId } from '../contract'

interface Layout {
  table: TileId[][]
  rack: TileId[]
}

export interface Arrangement extends Layout {
  /** The committed state this turn started from. */
  base: Layout
  selected: TileId | null
  past: Layout[]
}

/** Where a tile is going. `index` is a position in the set or rack as currently shown. */
export type Place = { to: 'set'; set: number; index: number } | { to: 'new' } | { to: 'rack'; index?: number }

export function startArrangement(table: TileId[][], rack: TileId[]): Arrangement {
  const base = { table: table.map((s) => [...s]), rack: [...rack] }
  return { base, table: base.table.map((s) => [...s]), rack: [...rack], selected: null, past: [] }
}

export function select(a: Arrangement, id: TileId | null): Arrangement {
  return { ...a, selected: a.selected === id ? null : id }
}

export function locate(
  a: Layout,
  id: TileId,
): { in: 'rack'; index: number } | { in: 'set'; set: number; index: number } | null {
  const r = a.rack.indexOf(id)
  if (r >= 0) return { in: 'rack', index: r }
  for (let s = 0; s < a.table.length; s++) {
    const i = a.table[s]!.indexOf(id)
    if (i >= 0) return { in: 'set', set: s, index: i }
  }
  return null
}

/** True if the tile was on the table when the turn started. */
export function wasOnTable(a: Arrangement, id: TileId): boolean {
  return a.base.table.some((s) => s.includes(id))
}

/**
 * Move a tile. `canEditTable` is false when it isn't your turn: then only the rack can be reordered.
 * Returns the same object when the move isn't allowed, so callers can compare by reference.
 */
export function moveTile(a: Arrangement, id: TileId, place: Place, canEditTable: boolean): Arrangement {
  const from = locate(a, id)
  if (!from) return a
  const touchesTable = from.in === 'set' || place.to !== 'rack'
  if (touchesTable && !canEditTable) return a
  if (place.to === 'rack' && wasOnTable(a, id)) return a

  const table = a.table.map((s) => [...s])
  const rack = [...a.rack]
  if (from.in === 'rack') rack.splice(from.index, 1)
  else table[from.set]!.splice(from.index, 1)

  if (place.to === 'rack') {
    let i = place.index ?? rack.length
    if (from.in === 'rack' && from.index < i) i -= 1
    rack.splice(clamp(i, 0, rack.length), 0, id)
  } else if (place.to === 'new') {
    table.push([id])
  } else {
    const target = table[place.set]
    if (!target) return a
    let i = place.index
    if (from.in === 'set' && from.set === place.set && from.index < i) i -= 1
    target.splice(clamp(i, 0, target.length), 0, id)
  }

  const next = { table: table.filter((s) => s.length > 0), rack }
  if (sameLayout(next, a)) return { ...a, selected: null }
  // Tidying the rack doesn't change the move, so only table changes can be undone.
  const past = touchesTable ? [...a.past, { table: a.table, rack: a.rack }] : a.past
  return { ...a, ...next, selected: null, past }
}

/** Take back the last change to the table, keeping the player's rack order. */
export function undo(a: Arrangement): Arrangement {
  const prev = a.past.at(-1)
  if (!prev) return a
  return { ...a, table: prev.table, rack: keepOrder(a.rack, prev.rack), selected: null, past: a.past.slice(0, -1) }
}

/** Put everything back as it was at the start of the turn, keeping the player's rack order. */
export function reset(a: Arrangement): Arrangement {
  if (a.past.length === 0) return a
  const rack = keepOrder(a.rack, a.base.rack)
  return { ...a, table: a.base.table.map((s) => [...s]), rack, selected: null, past: [] }
}

/** Replace the rack order (sorting). Not an undo step: it doesn't change the move. */
export function setRackOrder(a: Arrangement, order: TileId[]): Arrangement {
  return { ...a, rack: keepOrder(order, a.rack) }
}

/**
 * The committed state changed under the player (their turn arrived late, or history changed).
 * Reset the table to the new state but keep their rack order (ui.md, "Rebasing a turn").
 */
export function rebase(a: Arrangement, table: TileId[][], rack: TileId[]): Arrangement {
  const placed = placedThisTurn(a)
  const preferred = [...a.rack, ...placed]
  // A selected rack tile stays selected: other players' moves shouldn't interrupt what you're doing.
  const selected = a.selected !== null && rack.includes(a.selected) && a.rack.includes(a.selected) ? a.selected : null
  return {
    ...startArrangement(table, keepOrder(preferred, rack)),
    base: { table: table.map((s) => [...s]), rack },
    selected,
  }
}

/** Tiles the player has moved from their rack onto the table this turn. */
export function placedThisTurn(a: Arrangement): Set<TileId> {
  const out = new Set<TileId>()
  for (const s of a.table) for (const id of s) if (a.base.rack.includes(id)) out.add(id)
  return out
}

/** True if the table differs from the start of the turn. Reordering the rack doesn't count. */
export function isDirty(a: Arrangement): boolean {
  return !sameLayout({ table: a.table, rack: [] }, { table: a.base.table, rack: [] })
}

/** For each working set, whether it differs from every set at the start of the turn (shown with a gold outline). */
export function changedSets(a: Arrangement): boolean[] {
  const before = new Set(a.base.table.map((s) => s.join(',')))
  return a.table.map((s) => !before.has(s.join(',')))
}

/** `preferred` order first, for tiles that are in `ids`; then any of `ids` not mentioned, in their order. */
function keepOrder(preferred: TileId[], ids: TileId[]): TileId[] {
  const want = new Set(ids)
  const out = preferred.filter((id) => want.has(id))
  const seen = new Set(out)
  for (const id of ids) if (!seen.has(id)) out.push(id)
  return out
}

function sameLayout(x: Layout, y: Layout): boolean {
  return (
    x.rack.join(',') === y.rack.join(',') &&
    x.table.length === y.table.length &&
    x.table.every((s, i) => s.join(',') === y.table[i]!.join(','))
  )
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Build sets from rack tiles, as if the player had placed them one by one (for demos and tests). */
export function applyDraft(a: Arrangement, draft: TileId[][]): Arrangement {
  let out = a
  for (const set of draft) {
    const [first, ...rest] = set
    if (first === undefined) continue
    out = moveTile(out, first, { to: 'new' }, true)
    const at = out.table.length - 1
    for (const id of rest) out = moveTile(out, id, { to: 'set', set: at, index: out.table[at]!.length }, true)
  }
  return out
}

/**
 * True if two tables hold the same sets, ignoring the order of sets and of tiles within a set.
 * The engine stores sets in canonical order, so a move we sent comes back rearranged.
 */
export function sameSets(x: TileId[][], y: TileId[][]): boolean {
  const key = (t: TileId[][]) =>
    t
      .map((s) => [...s].sort((a, b) => a - b).join(','))
      .sort()
      .join('|')
  return x.length === y.length && key(x) === key(y)
}
