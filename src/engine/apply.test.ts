import { describe, expect, it } from 'vitest'
import { apply, seatOnTurn } from './apply'
import { B, C4, J0, K, O, R, stateWith, t } from './testing'
import type { GameState, Move } from './types'

function must(s: GameState, move: Move): GameState {
  const r = apply(s, move)
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`)
  return r.value
}
const code = (s: GameState, move: Move) => {
  const r = apply(s, move)
  return r.ok ? 'ok' : r.error.code
}

describe('draw', () => {
  it('AC-ENG-16: takes the next pool tile, sorts the rack and passes the turn', () => {
    const s = stateWith({ racks: [[t(R, 5)], [t(B, 5)]], pool: [t(R, 1), t(R, 2)] })
    const next = must(s, { type: 'draw' })
    expect(next.racks[0]).toEqual([t(R, 1), t(R, 5)])
    expect(next.poolPos).toBe(1)
    expect(next.turn).toBe(1)
    expect(next.turnNo).toBe(1)
    expect(next.passes).toBe(0)
    expect(s.racks[0]).toEqual([t(R, 5)]) // the old state is untouched
  })

  it('AC-ENG-16, AC-ENG-22: is a pass with an empty pool, and a full round of passes ends the game', () => {
    const s = stateWith({ racks: [[t(R, 5), J0], [t(B, 2), t(B, 3)], [t(O, 9)]] })
    const a = must(s, { type: 'draw' })
    expect(a.passes).toBe(1)
    const b = must(a, { type: 'draw' })
    expect(b.result).toBeUndefined()
    const c = must(b, { type: 'draw' })
    // Totals: seat 0 = 35, seat 1 = 5, seat 2 = 9. Seat 1 wins.
    expect(c.result).toEqual({ reason: 'stalemate', winner: 1, scores: [-30, 34, -4] })
    expect(code(c, { type: 'draw' })).toBe('game-over')
  })
})

describe('skip', () => {
  it('AC-ENG-17: draws timeoutDraw tiles, as many as the pool has', () => {
    const pool = [t(R, 1), t(R, 2)]
    expect(must(stateWith({ racks: [[], []], pool }), { type: 'skip' }).racks[0]).toHaveLength(1)
    const three = { ...C4, timeoutDraw: 3 as const }
    const s = must(stateWith({ racks: [[], []], pool, config: three }), { type: 'skip' })
    expect(s.racks[0]).toEqual(pool)
    expect(s.passes).toBe(0)
  })
})

describe('play', () => {
  it('AC-ENG-13: opens, removes the tiles from the rack and passes the turn', () => {
    const s = stateWith({ racks: [[t(R, 10), t(R, 11), t(R, 12), t(B, 1)], [t(B, 2)]] })
    const next = must(s, { type: 'play', table: [[t(R, 10), t(R, 11), t(R, 12)]] })
    expect(next.racks[0]).toEqual([t(B, 1)])
    expect(next.opened).toEqual([true, false])
    expect(seatOnTurn(next)).toBe(1)
  })

  it('AC-ENG-20: leaves the state alone on an invalid play', () => {
    const s = stateWith({ racks: [[t(R, 1), t(R, 2), t(R, 3)], [t(B, 2)]] })
    const before = structuredClone(s)
    expect(code(s, { type: 'play', table: [[t(R, 1), t(R, 2), t(R, 3)]] })).toBe('opening-too-low')
    expect(s).toEqual(before)
  })

  it('AC-ENG-21: ends the game when the rack empties: losers pay their rack, joker 30', () => {
    const s = stateWith({
      racks: [[t(R, 10), t(R, 11), t(R, 12)], [t(B, 2), J0], [t(K, 13)]],
    })
    const next = must(s, { type: 'play', table: [[t(R, 10), t(R, 11), t(R, 12)]] })
    expect(next.result).toEqual({ reason: 'out', winner: 0, scores: [45, -32, -13] })
  })
})

describe('drop', () => {
  it('AC-ENG-18: moves the rack to the end of the pool and skips the seat from then on', () => {
    const s = stateWith({ racks: [[t(R, 1)], [t(B, 9), t(B, 2)], [t(O, 3)]], pool: [t(K, 4)] })
    const next = must(s, { type: 'drop', seat: 1 })
    expect(next.pool).toEqual([t(K, 4), t(B, 2), t(B, 9)])
    expect(next.racks[1]).toEqual([])
    expect(seatOnTurn(next)).toBe(0)
    const after = must(next, { type: 'draw' })
    expect(seatOnTurn(after)).toBe(2)
  })

  it('AC-ENG-27: a stalemate tie goes to the tied seat earliest in the turn order', () => {
    const s = { ...stateWith({ racks: [[t(R, 5)], [t(B, 5)], [t(O, 9)]] }), order: [2, 1, 0] }
    const end = [1, 2, 3].reduce((x) => must(x, { type: 'draw' }), s)
    expect(end.result).toEqual({ reason: 'stalemate', winner: 1, scores: [0, 4, -4] })
  })

  it('AC-ENG-18: passes the turn on if the seat on turn drops', () => {
    const s = stateWith({ racks: [[t(R, 1)], [t(B, 2)], [t(O, 3)]] })
    expect(seatOnTurn(must(s, { type: 'drop', seat: 0 }))).toBe(1)
  })

  it('AC-ENG-23: ends the game when one player remains', () => {
    const s = stateWith({ racks: [[t(R, 1)], [t(B, 2)]] })
    const next = must(s, { type: 'drop', seat: 0 })
    expect(next.result).toEqual({ reason: 'last-standing', winner: 1, scores: [0, 0] })
  })

  it('AC-ENG-18: rejects unknown and already dropped seats', () => {
    const s = stateWith({ racks: [[t(R, 1)], [t(B, 2)], [t(O, 3)]] })
    expect(code(s, { type: 'drop', seat: 3 })).toBe('bad-seat')
    expect(code(s, { type: 'drop', seat: -1 })).toBe('bad-seat')
    expect(code(must(s, { type: 'drop', seat: 2 }), { type: 'drop', seat: 2 })).toBe('seat-inactive')
  })

  it('AC-ENG-22: does not count dropped seats in a stalemate', () => {
    const s = stateWith({ racks: [[t(R, 5)], [t(B, 9)], [t(O, 2)]] })
    const a = must(s, { type: 'drop', seat: 2 }) // rack goes to the pool, so the pool isn't empty
    const b = must(a, { type: 'draw' }) // seat 0 draws O2
    const c = must(b, { type: 'draw' }) // seat 1 passes
    const d = must(c, { type: 'draw' }) // seat 0 passes
    expect(d.result).toEqual({ reason: 'stalemate', winner: 0, scores: [2, -2, 0] })
  })
})

describe('bad input', () => {
  it('AC-ENG-20: accepts no move of any kind after the game ends', () => {
    const s = stateWith({ racks: [[t(R, 10), t(R, 11), t(R, 12)], [t(B, 2)], [t(B, 3)]], pool: [t(O, 1)] })
    const over = must(s, { type: 'play', table: [[t(R, 10), t(R, 11), t(R, 12)]] })
    for (const move of [
      { type: 'draw' },
      { type: 'skip' },
      { type: 'drop', seat: 1 },
      { type: 'play', table: [[t(R, 10), t(R, 11), t(R, 12), t(B, 2)]] },
    ] as Move[])
      expect(code(over, move)).toBe('game-over')
  })

  it('AC-ENG-20: rejects unknown move types', () => {
    const s = stateWith({ racks: [[], []] })
    expect(code(s, { type: 'cheat' } as never)).toBe('bad-move')
    expect(code(s, null as never)).toBe('bad-move')
  })
})
