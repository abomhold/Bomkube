// The strict joker rule (Config.strictJoker). See docs/engine.md ("Rule options").
//
// A joker that was on the table and is "taken out" of its set must be
//   (a) replaced: a tile with a face the joker stood for joins the old set's remaining tiles, and
//   (b) reused: the joker ends up in a set with at least one tile played from the rack this turn.
// The rule's third part, playing at least one rack tile, holds for every play already.
//
// A joker's faces are every (colour, value) it can stand for under any valid reading of its set:
// one face in a run, the missing colours in a group. A joker counts as kept, not taken out, while
// its old and new faces overlap, so adding tiles around a joker never triggers the rule.

import { readGroup, readRun } from './sets'
import { colour, isJoker, value } from './tiles'
import { type Config, fail, type Outcome, ok, type TileId } from './types'

/** A face as a number: colour * maxValue + (value - 1), the same as copy 0's tile ID. */
const faceOf = (c: Config, id: TileId): number => colour(c, id) * c.maxValue + value(c, id) - 1

/** Every face the joker at `index` of `set` can stand for. */
export function jokerFaces(c: Config, set: readonly TileId[], index: number): Set<number> {
  const faces = new Set<number>()
  const run = readRun(c, set)
  if (run?.kind === 'run') {
    const real = set.find((id) => !isJoker(c, id))!
    faces.add(colour(c, real) * c.maxValue + run.start + index - 1)
  }
  const group = readGroup(c, set)
  if (group?.kind === 'group') {
    const used = new Set(set.filter((id) => !isJoker(c, id)).map((id) => colour(c, id)))
    for (let col = 0; col < c.colours; col++) if (!used.has(col)) faces.add(col * c.maxValue + group.value - 1)
  }
  return faces
}

const overlaps = (a: Set<number>, b: Set<number>): boolean => [...a].some((f) => b.has(f))

/** Checks the strict joker rule for a play. Both tables must be canonical and the play otherwise valid. */
export function checkStrictJoker(
  c: Config,
  oldTable: readonly (readonly TileId[])[],
  newTable: readonly (readonly TileId[])[],
  added: readonly TileId[],
): Outcome<null> {
  const newSetOf = new Map<TileId, readonly TileId[]>()
  for (const set of newTable) for (const id of set) newSetOf.set(id, set)
  const fromRack = new Set(added)

  for (const oldSet of oldTable) {
    for (let i = 0; i < oldSet.length; i++) {
      const joker = oldSet[i]!
      if (!isJoker(c, joker)) continue
      const oldFaces = jokerFaces(c, oldSet, i)
      const newSet = newSetOf.get(joker)!
      if (overlaps(oldFaces, jokerFaces(c, newSet, newSet.indexOf(joker)))) continue

      // (a) Replaced: a tile with one of the joker's faces, not from the old set, now sits with its remaining tiles.
      const oldReal = oldSet.filter((id) => !isJoker(c, id))
      const replaced = newTable.some(
        (set) =>
          set.some((id) => oldReal.includes(id)) &&
          set.some((id) => !isJoker(c, id) && !oldSet.includes(id) && oldFaces.has(faceOf(c, id))),
      )
      if (!replaced) return fail('joker-not-replaced', `joker ${joker} was taken without the tile it stood for`)

      // (b) Reused: the joker joins a set with a tile from the rack.
      if (!newSet.some((id) => fromRack.has(id))) {
        return fail('joker-not-reused', `joker ${joker} must go into a new set with a tile from the rack`)
      }
    }
  }
  return ok(null)
}
