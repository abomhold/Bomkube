import { describe, expect, it } from 'vitest'
import { validatePlay } from './play'
import { B, C4, J0, J1, K, O, R, t } from './testing'
import type { TileId } from './types'

const run = (col: number, from: number, to: number, copy = 0) =>
  Array.from({ length: to - from + 1 }, (_, i) => t(col, from + i, copy))

function check(opts: { table?: TileId[][]; rack: TileId[]; opened?: boolean }, proposed: unknown) {
  const r = validatePlay(
    { config: C4, table: opts.table ?? [], rack: opts.rack, opened: opts.opened ?? true },
    proposed,
  )
  return r.ok ? r.value : r.error.code
}

describe('tile conservation', () => {
  const rack = [t(R, 10), t(R, 11), t(R, 12), t(B, 1)]

  it('AC-ENG-13: derives the new rack from the table', () => {
    expect(check({ rack }, [run(R, 10, 12)])).toEqual({
      table: [run(R, 10, 12)],
      rack: [t(B, 1)],
      added: run(R, 10, 12),
    })
  })

  it('AC-ENG-12: tells duplicate copies of the same face apart', () => {
    // The player holds the second red 10, not the first.
    expect(check({ rack: [t(R, 10, 1), t(R, 11), t(R, 12)] }, [run(R, 10, 12)])).toBe('not-in-rack')
    expect(check({ rack: [t(R, 10, 1), t(R, 11), t(R, 12)] }, [[t(R, 10, 1), t(R, 11), t(R, 12)]])).not.toBeTypeOf(
      'string',
    )
  })

  it('AC-ENG-12: rejects an ID used twice', () => {
    expect(check({ rack }, [run(R, 10, 12), [t(R, 10), t(B, 10), t(O, 10)]])).toBe('duplicate-tile')
  })

  it('AC-ENG-12: rejects moving a tile from the table back to a rack', () => {
    const table = [run(B, 3, 6)]
    expect(check({ table, rack }, [run(B, 3, 5), run(R, 10, 12)])).toBe('table-tile-removed')
  })

  it('AC-ENG-12: rejects a play that adds nothing', () => {
    const table = [run(B, 3, 6)]
    expect(check({ table, rack }, [run(B, 3, 6)])).toBe('nothing-played')
  })

  it('AC-ENG-12: rejects unknown IDs and malformed tables', () => {
    expect(check({ rack }, [[t(R, 10), t(R, 11), 999]])).toBe('unknown-tile')
    expect(check({ rack }, [[t(R, 10), t(R, 11), '3']])).toBe('unknown-tile')
    expect(check({ rack }, 'nope')).toBe('bad-move')
    expect(check({ rack }, [7])).toBe('bad-move')
  })

  it('AC-ENG-12: rejects an invalid set', () => {
    expect(check({ rack }, [[t(R, 10), t(R, 11), t(B, 1)]])).toBe('invalid-set')
  })

  it('AC-ENG-13: allows rearranging table sets once opened', () => {
    // Blue 3-6 is on the table. The player adds a second blue 5 and a blue 7 to make 3-4-5 and 5-6-7.
    const table = [run(B, 3, 6), [t(R, 5), t(O, 5), t(K, 5)]]
    const out = check({ table, rack: [t(B, 5, 1), t(B, 7)] }, [
      [t(B, 3), t(B, 4), t(B, 5)],
      [t(B, 5, 1), t(B, 6), t(B, 7)],
      [t(R, 5), t(O, 5), t(K, 5)],
    ])
    expect(out).toMatchObject({ rack: [], added: [t(B, 5, 1), t(B, 7)].sort((a, b) => a - b) })
  })

  it('AC-ENG-11: normalises the table so the same meaning gives the same bytes', () => {
    const a = check({ rack }, [[t(R, 12), t(R, 10), t(R, 11)]])
    const b = check({ rack }, [run(R, 10, 12)])
    expect(a).toEqual(b)
    const two = [...run(R, 10, 12), ...run(B, 3, 5)]
    expect(check({ rack: two }, [run(R, 10, 12), run(B, 3, 5)])).toEqual(
      check({ rack: two }, [run(B, 3, 5), run(R, 10, 12)]),
    )
  })
})

describe('opening meld', () => {
  const opening = (rack: TileId[], proposed: TileId[][], table: TileId[][] = []) =>
    check({ table, rack, opened: false }, proposed)

  it('AC-ENG-14: accepts exactly 30', () => {
    // 9 + 10 + 11 = 30
    expect(opening(run(R, 9, 11), [run(R, 9, 11)])).not.toBeTypeOf('string')
  })

  it('AC-ENG-14: rejects 29', () => {
    // Run 2-3-4-5 (14) + run 4-5-6 (15) = 29.
    expect(opening([...run(R, 2, 5), ...run(B, 4, 6)], [run(R, 2, 5), run(B, 4, 6)])).toBe('opening-too-low')
  })

  it('AC-ENG-14: counts a joker as the tile it stands for', () => {
    // J 10 11: joker as 9, worth 30.
    expect(opening([J0, t(R, 10), t(R, 11)], [[J0, t(R, 10), t(R, 11)]])).not.toBeTypeOf('string')
  })

  it('AC-ENG-10, AC-ENG-14: takes the higher reading of an ambiguous set', () => {
    // J J 10: group of 10s = 30 (a run 8-9-10 is 27).
    expect(opening([J0, J1, t(R, 10)], [[J0, J1, t(R, 10)]])).not.toBeTypeOf('string')
  })

  it('AC-ENG-14: rejects touching a set already on the table, even if the total is enough', () => {
    const table = [run(B, 3, 6)]
    expect(opening([t(B, 7), ...run(R, 10, 12)], [[...run(B, 3, 6), t(B, 7)], run(R, 10, 12)], table)).toBe(
      'opening-touches-table',
    )
  })

  it('AC-ENG-15: can be turned off with openingPoints 0: no minimum, and the table is usable at once', () => {
    const off = { ...C4, openingPoints: 0 }
    const first = validatePlay({ config: off, table: [], rack: run(R, 1, 3), opened: false }, [run(R, 1, 3)])
    expect(first.ok).toBe(true)
    const table = [run(B, 3, 6)]
    const touch = validatePlay({ config: off, table, rack: [t(B, 7)], opened: false }, [[...run(B, 3, 6), t(B, 7)]])
    expect(touch.ok).toBe(true)
  })

  it('AC-ENG-14: counts an old joker set as untouched whatever order it is re-sent in', () => {
    const table = [[J0, J1, t(R, 7)]]
    for (const resent of [
      [t(R, 7), J0, J1],
      [J0, t(R, 7), J1],
      [J1, J0, t(R, 7)],
    ]) {
      expect(opening(run(B, 10, 12), [resent, run(B, 10, 12)], table)).not.toBeTypeOf('string')
    }
  })

  it('AC-ENG-14: leaves existing sets alone and counts only the new ones', () => {
    const table = [run(B, 3, 6)]
    expect(opening(run(R, 10, 12), [run(B, 3, 6), run(R, 10, 12)], table)).not.toBeTypeOf('string')
    expect(opening(run(R, 8, 10), [run(B, 3, 6), run(R, 8, 10)], table)).toBe('opening-too-low')
  })
})
