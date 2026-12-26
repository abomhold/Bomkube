import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { canonicalSet, isValidSet, readGroup, readRun } from './sets'
import { B, C4, J0, J1, K, O, R, t } from './testing'

const valid = (tiles: number[]) => isValidSet(C4, tiles)

describe('runs', () => {
  it('AC-ENG-7: accepts consecutive values in one colour, in any order without jokers', () => {
    expect(valid([t(R, 3), t(R, 4), t(R, 5)])).toBe(true)
    expect(canonicalSet(C4, [t(R, 5), t(R, 3), t(R, 4)])?.tiles).toEqual([t(R, 3), t(R, 4), t(R, 5)])
    expect(valid([t(R, 1), t(R, 2), t(R, 3), t(R, 4), t(R, 5), t(R, 6), t(R, 7), t(R, 8), t(R, 9)])).toBe(true)
  })

  it('AC-ENG-7: rejects mixed colours, gaps, repeats and short runs', () => {
    expect(valid([t(R, 3), t(B, 4), t(R, 5)])).toBe(false)
    expect(valid([t(R, 3), t(R, 4), t(R, 6)])).toBe(false)
    expect(valid([t(R, 3), t(R, 4), t(R, 4, 1), t(R, 5)])).toBe(false)
    expect(valid([t(R, 3), t(R, 4)])).toBe(false)
  })

  it('AC-ENG-9: places jokers by position, at either end or in the middle', () => {
    expect(readRun(C4, [J0, t(R, 5), t(R, 6)])).toMatchObject({ start: 4, points: 15 })
    expect(readRun(C4, [t(R, 5), t(R, 6), J0])).toMatchObject({ start: 5, points: 18 })
    expect(readRun(C4, [t(R, 5), J0, t(R, 7)])).toMatchObject({ start: 5, points: 18 })
    expect(readRun(C4, [J0, J1, t(R, 9), t(R, 10)])).toMatchObject({ start: 7 })
  })

  it('AC-ENG-9: lets a joker stand for 1 or 13', () => {
    expect(readRun(C4, [J0, t(R, 2), t(R, 3)])).toMatchObject({ start: 1, points: 6 })
    expect(readRun(C4, [t(R, 11), t(R, 12), J0])).toMatchObject({ start: 11, points: 36 })
  })

  it('AC-ENG-7: rejects runs that run off either end (no wrap-around)', () => {
    expect(valid([J0, t(R, 1), t(R, 2)])).toBe(false)
    expect(valid([t(R, 12), t(R, 13), J0])).toBe(false)
    expect(valid([t(R, 12), t(R, 13), t(R, 1)])).toBe(false)
  })

  it('AC-ENG-9: needs joker runs in ascending order', () => {
    expect(valid([t(R, 7), J0, t(R, 5)])).toBe(false)
  })
})

describe('groups', () => {
  it('AC-ENG-8: accepts 3 or 4 tiles of one value with distinct colours, in any order', () => {
    expect(valid([t(R, 7), t(B, 7), t(O, 7)])).toBe(true)
    expect(valid([t(K, 7), t(R, 7), t(O, 7), t(B, 7)])).toBe(true)
  })

  it('AC-ENG-11: stores groups sorted by colour, jokers last', () => {
    expect(canonicalSet(C4, [J0, t(K, 7), t(R, 7)])?.tiles).toEqual([t(R, 7), t(K, 7), J0])
  })

  it('AC-ENG-8: rejects repeated colours, mixed values and more tiles than colours', () => {
    expect(valid([t(R, 7), t(R, 7, 1), t(B, 7)])).toBe(false)
    expect(valid([t(R, 7), t(B, 8), t(O, 7)])).toBe(false)
    expect(valid([t(R, 7), t(B, 7), t(O, 7), t(K, 7), J0])).toBe(false)
  })

  it('AC-ENG-8: accepts two jokers in a group', () => {
    expect(readGroup(C4, [t(R, 12), J0, J1])).toMatchObject({ value: 12, points: 36 })
    expect(valid([t(R, 13), J0, J1])).toBe(true) // only as a group: a run would pass 13
  })
})

describe('ambiguous and degenerate sets', () => {
  it('AC-ENG-9: rejects all-joker sets', () => {
    expect(valid([J0, J1])).toBe(false)
    expect(readRun(C4, [J0, J1, J0])).toBeNull()
    expect(readGroup(C4, [J0, J1, J0])).toBeNull()
  })

  it('AC-ENG-10: scores joker, joker, 7 as the higher reading (group of 7s = 21, not run 5-6-7 = 18)', () => {
    expect(canonicalSet(C4, [J0, J1, t(R, 7)])?.points).toBe(21)
  })
})

describe('properties', () => {
  const runArb = fc
    .record({
      col: fc.integer({ min: 0, max: 3 }),
      start: fc.integer({ min: 1, max: 11 }),
      len: fc.integer({ min: 3, max: 13 }),
    })
    .filter(({ start, len }) => start + len - 1 <= 13)
    .chain((r) =>
      fc.record({ r: fc.constant(r), jokers: fc.array(fc.boolean(), { minLength: r.len, maxLength: r.len }) }),
    )

  it('AC-ENG-9: any run with up to two jokers in place is valid and keeps its order', async () => {
    await fc.assert(
      fc.property(runArb, ({ r, jokers }) => {
        let used = 0
        const tiles = Array.from({ length: r.len }, (_, i) => {
          if (jokers[i] && used < 2) return used++ === 0 ? J0 : J1
          return t(r.col, r.start + i)
        })
        fc.pre(tiles.some((id) => id < J0))
        const set = canonicalSet(C4, tiles)
        expect(set).not.toBeNull()
        expect(set!.tiles).toEqual(tiles)
      }),
    )
  })

  it('AC-ENG-8, AC-ENG-11: any group of distinct colours is valid in any order, and canonical form ignores input order', async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 13 }),
        fc.shuffledSubarray([R, B, O, K], { minLength: 3, maxLength: 4 }),
        (v, cols) => {
          const tiles = cols.map((col) => t(col, v))
          const sorted = canonicalSet(C4, tiles)
          expect(sorted?.points).toBe(v * tiles.length)
          expect(canonicalSet(C4, tiles.slice().reverse())?.tiles).toEqual(sorted?.tiles)
        },
      ),
    )
  })
})
