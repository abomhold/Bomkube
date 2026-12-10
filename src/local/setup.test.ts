import { describe, expect, it } from 'vitest'
import { defaultConfig } from '../engine'
import { checkSetup, defaultSetup, setupConfig, spareName } from './setup'

const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, bot: i > 0 }))

describe('checkSetup', () => {
  it('AC-DEMO-1: accepts 2 to 10 seats and trims names', () => {
    for (const n of [2, 4, 10]) expect(checkSetup({ seats: seats(n), openingPoints: 30 }).ok).toBe(true)
    const r = checkSetup({
      seats: [
        { name: '  Alex ', bot: false },
        { name: 'Maya', bot: true },
      ],
      openingPoints: 0,
    })
    expect(r).toEqual({
      ok: true,
      setup: {
        seats: [
          { name: 'Alex', bot: false },
          { name: 'Maya', bot: true },
        ],
        openingPoints: 0,
      },
    })
  })

  it.each([
    ['one seat', { seats: seats(1), openingPoints: 30 }],
    ['eleven seats', { seats: seats(11), openingPoints: 30 }],
    [
      'a bot in seat 0',
      {
        seats: [
          { name: 'A', bot: true },
          { name: 'B', bot: false },
        ],
        openingPoints: 30,
      },
    ],
    [
      'an empty name',
      {
        seats: [
          { name: 'A', bot: false },
          { name: '   ', bot: true },
        ],
        openingPoints: 30,
      },
    ],
    [
      'a long name',
      {
        seats: [
          { name: 'A', bot: false },
          { name: 'x'.repeat(21), bot: true },
        ],
        openingPoints: 30,
      },
    ],
    ['odd opening points', { seats: seats(2), openingPoints: 31 }],
    ['a seat without a bot flag', { seats: [{ name: 'A', bot: false }, { name: 'B' }], openingPoints: 30 }],
    ['not an object', null],
    ['no seats', { openingPoints: 30 }],
  ])('AC-DEMO-1: refuses %s with a reason', (_label, raw) => {
    const r = checkSetup(raw)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.reason).not.toBe('')
  })
})

describe('setupConfig', () => {
  it('AC-DEMO-2: the default tile set for the seat count, with the chosen opening points', () => {
    for (const n of [2, 5, 10]) {
      const setup = { seats: seats(n), openingPoints: 50 as const }
      expect(setupConfig(setup)).toEqual({ ...defaultConfig(n), openingPoints: 50 })
    }
  })
})

describe('defaults', () => {
  it('defaultSetup is a valid game against three bots', () => {
    const setup = defaultSetup('Alex')
    expect(checkSetup(setup)).toEqual({ ok: true, setup })
    expect(setup.seats.map((s) => s.bot)).toEqual([false, true, true, true])
  })

  it('spareName picks a name nobody has', () => {
    const setup = defaultSetup('Alex')
    expect(setup.seats.map((s) => s.name)).not.toContain(spareName(setup.seats))
  })
})
