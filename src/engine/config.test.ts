import { describe, expect, it } from 'vitest'
import { checkConfig, defaultConfig, tileCount } from './config'

describe('defaultConfig', () => {
  it.each([
    [2, 2, 2, 106],
    [4, 2, 2, 106],
    [5, 3, 4, 160],
    [6, 3, 4, 160],
    [7, 4, 6, 214],
    [8, 4, 6, 214],
    [9, 5, 8, 268],
    [10, 5, 8, 268],
  ])('AC-ENG-1: %i players: %i copies, %i jokers, %i tiles', (players, copies, jokers, total) => {
    const c = defaultConfig(players)
    expect(c.copies).toBe(copies)
    expect(c.jokers).toBe(jokers)
    expect(tileCount(c)).toBe(total)
    expect(c.handSize).toBe(14)
    expect(c.openingPoints).toBe(30)
  })

  it('AC-ENG-1: rejects player counts outside 2–10', () => {
    expect(() => defaultConfig(1)).toThrow(RangeError)
    expect(() => defaultConfig(11)).toThrow(RangeError)
    expect(() => defaultConfig(2.5)).toThrow(RangeError)
  })
})

describe('checkConfig', () => {
  it('AC-ENG-2: accepts every default config at its player count', () => {
    for (let p = 2; p <= 10; p++) expect(checkConfig(defaultConfig(p), p).ok).toBe(true)
  })

  it('AC-ENG-2: drops unknown fields', () => {
    const r = checkConfig({ ...defaultConfig(2), extra: 1 } as never, 2)
    expect(r.ok && Object.keys(r.value)).not.toContain('extra')
  })

  it.each([
    [{ colours: 0 }, 'bad-config'],
    [{ maxValue: 2.5 }, 'bad-config'],
    [{ copies: -1 }, 'bad-config'],
    [{ jokers: undefined }, 'bad-config'],
    [{ handSize: '14' }, 'bad-config'],
    [{ timeoutDraw: 2 }, 'bad-config'],
    [{ strictJoker: 1 }, 'bad-config'],
    [{ handSize: 60 }, 'bad-config'], // 4 * 60 > 106
  ])('AC-ENG-2: rejects %o', (patch, code) => {
    const r = checkConfig({ ...defaultConfig(4), ...patch } as never, 4)
    expect(r.ok ? 'ok' : r.error.code).toBe(code)
  })

  it('AC-ENG-2: rejects a bad seat count', () => {
    const r = checkConfig(defaultConfig(4), 11)
    expect(r.ok ? 'ok' : r.error.code).toBe('bad-seat-count')
  })
})
