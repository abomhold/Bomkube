import { describe, expect, it } from 'vitest'
import { defaultConfig, jokerId, tileId } from '../engine'
import type { Deck } from '../ui/contract'
import { engineRules } from './rules'

const c = defaultConfig(4)
const deck: Deck = { colours: c.colours, maxValue: c.maxValue, copies: c.copies, jokers: c.jokers }
const rules = engineRules(c)
const t = (col: number, val: number, copy = 0) => tileId(c, col, val, copy)
const J = jokerId(c, 0)

describe('checkSet', () => {
  it.each([
    ['a run', [t(0, 3), t(0, 4), t(0, 5)], { kind: 'run', points: 12 }],
    ['a run given out of order', [t(0, 5), t(0, 3), t(0, 4)], { kind: 'run', points: 12 }],
    ['a group', [t(0, 7), t(1, 7), t(2, 7)], { kind: 'group', points: 21 }],
    ['a run with a joker in the middle', [t(1, 10), J, t(1, 12)], { kind: 'run', points: 33 }],
    ['a group with a joker', [t(0, 9), t(1, 9), J], { kind: 'group', points: 27 }],
    ['two tiles', [t(0, 3), t(0, 4)], { kind: 'invalid', points: 0 }],
    ['a run with a gap', [t(0, 3), t(0, 4), t(0, 6)], { kind: 'invalid', points: 0 }],
    ['a group with a repeated colour', [t(0, 7), t(0, 7, 1), t(1, 7)], { kind: 'invalid', points: 0 }],
    ['a run past the top value', [t(0, 12), t(0, 13), J], { kind: 'invalid', points: 0 }],
    ['nothing', [], { kind: 'invalid', points: 0 }],
  ] as const)('AC-DEMO-3: %s', (_label, tiles, expected) => {
    expect(rules.checkSet(deck, [...tiles])).toEqual(expected)
  })
})

describe('checkPlay', () => {
  const old = [[t(0, 3), t(0, 4), t(0, 5)]]
  const big = [t(1, 10), t(1, 11), t(1, 12)] // 33 points
  const small = [t(2, 1), t(2, 2), t(2, 3)] // 6 points
  const check = (newTable: number[][], opened: boolean, openingPoints = 30) =>
    rules.checkPlay({ deck, oldTable: old, newTable, opened, openingPoints })

  it('AC-DEMO-4: accepts an opening meld worth enough', () => {
    expect(check([...old, big], false)).toEqual({ ok: true })
  })

  it('AC-DEMO-4: names an opening that is too low', () => {
    expect(check([...old, small], false)).toMatchObject({ ok: false, code: 'opening-points' })
  })

  it('AC-DEMO-4: names table tiles used before opening', () => {
    expect(check([[...old[0]!, t(0, 6)], big], false)).toMatchObject({ ok: false, code: 'opening-table' })
  })

  it('AC-DEMO-4: names an invalid set', () => {
    expect(check([...old, [t(1, 10), t(1, 11)]], true)).toMatchObject({ ok: false, code: 'invalid-sets' })
  })

  it('AC-DEMO-4: names a play that adds nothing', () => {
    expect(check(old, true)).toMatchObject({ ok: false, code: 'no-tiles' })
  })

  it('AC-DEMO-4: once opened, small plays and table tiles are fine', () => {
    expect(check([[...old[0]!, t(0, 6)]], true)).toEqual({ ok: true })
    expect(check([...old, small], true)).toEqual({ ok: true })
  })

  it('AC-DEMO-4: with opening points 0 the first play needs no minimum', () => {
    expect(check([[...old[0]!, t(0, 6)]], false, 0)).toEqual({ ok: true })
  })
})
