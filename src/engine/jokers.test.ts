import { describe, expect, it } from 'vitest'
import { jokerFaces } from './jokers'
import { validatePlay } from './play'
import { B, C4, J0, J1, K, O, R, t } from './testing'
import type { TileId } from './types'

const STRICT = { ...C4, strictJoker: true }
const face = (col: number, val: number) => col * 13 + val - 1

function strict(table: TileId[][], rack: TileId[], proposed: TileId[][], config = STRICT) {
  const r = validatePlay({ config, table, rack, opened: true }, proposed)
  return r.ok ? 'ok' : r.error.code
}

describe('jokerFaces', () => {
  it('gives one face in a run and the missing colours in a group', () => {
    expect([...jokerFaces(C4, [t(R, 4), J0, t(R, 6)], 1)]).toEqual([face(R, 5)])
    expect([...jokerFaces(C4, [t(R, 7), t(B, 7), J0], 2)].sort()).toEqual([face(O, 7), face(K, 7)].sort())
  })

  it('includes both readings of an ambiguous set', () => {
    // J J 7 (red): run 5-6-7, or a group of 7s.
    const faces = jokerFaces(C4, [J0, J1, t(R, 7)], 0)
    expect(faces.has(face(R, 5))).toBe(true)
    expect(faces.has(face(B, 7))).toBe(true)
  })
})

describe('strict joker rule', () => {
  it('AC-ENG-19: lets a joker be taken when replaced by its tile and reused with rack tiles', () => {
    const table = [[t(R, 4), J0, t(R, 6)]]
    expect(
      strict(
        table,
        [t(R, 5), t(B, 9), t(O, 9)],
        [
          [t(R, 4), t(R, 5), t(R, 6)],
          [t(B, 9), t(O, 9), J0],
        ],
      ),
    ).toBe('ok')
  })

  it('AC-ENG-19: accepts either missing colour as the replacement in a group of three', () => {
    const table = [[t(R, 7), t(B, 7), J0]]
    const rest = [t(B, 9), t(O, 9)]
    for (const col of [O, K]) {
      expect(
        strict(
          table,
          [t(col, 7), ...rest],
          [
            [t(R, 7), t(B, 7), t(col, 7)],
            [...rest, J0],
          ],
        ),
      ).toBe('ok')
    }
  })

  it('AC-ENG-19: accepts a replacement taken from another table set', () => {
    const table = [
      [t(R, 4), J0, t(R, 6)],
      [t(R, 5), t(B, 5), t(O, 5), t(K, 5)],
    ]
    const proposed = [
      [t(R, 4), t(R, 5), t(R, 6)],
      [t(B, 5), t(O, 5), t(K, 5)],
      [t(B, 9), t(O, 9), J0],
    ]
    expect(strict(table, [t(B, 9), t(O, 9)], proposed)).toBe('ok')
  })

  it('AC-ENG-19: rejects taking a joker without putting its tile in its place', () => {
    // Red 4-5-6-J: the joker is red 7. Taking it leaves a valid run, but no red 7 replaces it.
    const table = [[t(R, 4), t(R, 5), t(R, 6), J0]]
    const proposed = [
      [t(R, 4), t(R, 5), t(R, 6)],
      [t(B, 9), t(O, 9), J0],
    ]
    expect(strict(table, [t(B, 9), t(O, 9)], proposed)).toBe('joker-not-replaced')
    expect(strict(table, [t(B, 9), t(O, 9)], proposed, C4)).toBe('ok') // fine with the rule off
  })

  it('AC-ENG-19: rejects a taken joker that only joins table tiles', () => {
    const table = [
      [t(R, 4), J0, t(R, 6)],
      [t(B, 9), t(O, 9), t(K, 9)],
    ]
    const proposed = [
      [t(R, 4), t(R, 5), t(R, 6)],
      [t(B, 9), t(O, 9), t(K, 9), J0],
    ]
    expect(strict(table, [t(R, 5)], proposed)).toBe('joker-not-reused')
  })

  it('AC-ENG-19: does not apply when tiles are only added around a joker', () => {
    expect(strict([[J0, t(R, 5), t(R, 6)]], [t(R, 7)], [[J0, t(R, 5), t(R, 6), t(R, 7)]])).toBe('ok')
    expect(strict([[t(R, 7), t(B, 7), J0]], [t(O, 7)], [[t(R, 7), t(B, 7), t(O, 7), J0]])).toBe('ok')
  })
})
