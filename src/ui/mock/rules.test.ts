import { describe, expect, it } from 'vitest'
import type { Deck } from '../contract'
import { jokerId, tileId } from '../model/tiles'
import { checkPlay, checkSet } from './rules'

const deck: Deck = { colours: 4, maxValue: 13, copies: 2, jokers: 2 }
const t = (c: 'blue' | 'orange' | 'red' | 'black', v: number, copy = 0) => tileId(deck, c, v, copy)
const J = jokerId(deck)

describe('checkSet (stand-in)', () => {
  it('accepts runs and groups with their points', () => {
    expect(checkSet(deck, [t('red', 9), t('red', 10), t('red', 11)])).toEqual({ kind: 'run', points: 30 })
    expect(checkSet(deck, [t('blue', 7), t('orange', 7), t('black', 7)])).toEqual({ kind: 'group', points: 21 })
  })

  it('places jokers by position', () => {
    expect(checkSet(deck, [t('black', 3), t('black', 4), J, t('black', 6)])).toEqual({ kind: 'run', points: 18 })
    expect(checkSet(deck, [J, t('black', 1), t('black', 2)]).kind).toBe('invalid')
  })

  it('takes the higher reading of an ambiguous set', () => {
    expect(checkSet(deck, [J, jokerId(deck, 1), t('red', 7)])).toEqual({ kind: 'group', points: 21 })
  })

  it('rejects short, repeated-colour and all-joker sets', () => {
    expect(checkSet(deck, [t('red', 1), t('red', 2)]).kind).toBe('invalid')
    expect(checkSet(deck, [t('red', 5), t('red', 5, 1), t('blue', 5)]).kind).toBe('invalid')
    expect(checkSet(deck, [J, jokerId(deck, 1), J]).kind).toBe('invalid')
  })
})

describe('checkPlay (stand-in)', () => {
  const oldTable = [[t('red', 9), t('red', 10), t('red', 11)]]
  const base = { deck, oldTable, opened: true, openingPoints: 30 }

  it('needs a new tile', () => {
    expect(checkPlay({ ...base, newTable: oldTable })).toEqual({
      ok: false,
      code: 'no-tiles',
      reason: 'Place at least one tile',
    })
  })

  it('accepts extending a set once opened', () => {
    expect(checkPlay({ ...base, newTable: [[...oldTable[0]!, t('red', 12)]] })).toEqual({ ok: true })
  })

  it('enforces the opening total and forbids table tiles before opening', () => {
    const run = [t('blue', 8), t('blue', 9), t('blue', 10)]
    expect(checkPlay({ ...base, opened: false, newTable: [...oldTable, run] })).toMatchObject({
      code: 'opening-points',
    })
    const big = [t('blue', 10), t('blue', 11), t('blue', 12)]
    expect(checkPlay({ ...base, opened: false, newTable: [...oldTable, big] })).toEqual({ ok: true })
    expect(checkPlay({ ...base, opened: false, newTable: [[...oldTable[0]!, t('red', 12)], big] }).ok).toBe(false)
  })
})
