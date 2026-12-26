import { describe, expect, it } from 'vitest'
import { defaultConfig, tileCount } from './config'
import { colour, isJoker, isTile, jokerId, penalty, rackPenalty, tileId, tileLabel, value } from './tiles'

describe('tile IDs', () => {
  it('AC-ENG-6: round-trips colour, value and copy for every tile in every default set', () => {
    for (let p = 2; p <= 10; p++) {
      const c = defaultConfig(p)
      const seen = new Set<number>()
      for (let copy = 0; copy < c.copies; copy++) {
        for (let col = 0; col < c.colours; col++) {
          for (let v = 1; v <= c.maxValue; v++) {
            const id = tileId(c, col, v, copy)
            expect(isJoker(c, id)).toBe(false)
            expect(colour(c, id)).toBe(col)
            expect(value(c, id)).toBe(v)
            seen.add(id)
          }
        }
      }
      for (let j = 0; j < c.jokers; j++) {
        expect(isJoker(c, jokerId(c, j))).toBe(true)
        seen.add(jokerId(c, j))
      }
      expect(seen.size).toBe(tileCount(c))
      expect(Math.max(...seen)).toBe(tileCount(c) - 1)
    }
  })

  it('AC-ENG-6: knows which values are tile IDs', () => {
    const c = defaultConfig(2)
    expect(isTile(c, 0)).toBe(true)
    expect(isTile(c, 105)).toBe(true)
    for (const bad of [-1, 106, 1.5, '3', null, Number.NaN]) expect(isTile(c, bad)).toBe(false)
  })

  it('AC-ENG-21: scores a joker left on a rack as 30', () => {
    const c = defaultConfig(2)
    expect(penalty(c, jokerId(c))).toBe(30)
    expect(rackPenalty(c, [tileId(c, 0, 13), tileId(c, 1, 1), jokerId(c)])).toBe(44)
    expect(tileLabel(c, tileId(c, 2, 7))).toBe('c2:7')
  })
})
