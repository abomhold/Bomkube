import { describe, expect, it } from 'vitest'
import { toyRules as R, type ToyState } from './toy-rules'

const seed = `${'0'.repeat(63)}1`
const ok = (r: ReturnType<typeof R.apply>): ToyState => {
  if (!r.ok) throw new Error(r.error)
  return r.state
}

describe('toyRules', () => {
  it('parses configs and player moves, rejecting network-only moves', () => {
    expect(R.parseConfig({ target: 10 })).toEqual({ target: 10 })
    expect(R.parseConfig({ target: 0 })).toBeNull()
    expect(R.parseConfig('x')).toBeNull()
    expect(R.parseMove({ type: 'play', n: 9 })).toEqual({ type: 'play', n: 9 })
    expect(R.parseMove({ type: 'play', n: 0 })).toBeNull()
    expect(R.parseMove({ type: 'draw', x: 1 })).toBeNull()
    expect(R.parseMove({ type: 'skip' })).toBeNull()
    expect(R.parseMove({ type: 'drop', seat: 1 })).toBeNull()
  })

  it('rotates turns, skips dropped seats and ends at the target', () => {
    let s = R.init({ target: 10 }, 3, seed)
    expect(R.seatOnTurn(s)).toBe(0)
    s = ok(R.apply(s, { type: 'play', n: 5 }))
    expect(R.seatOnTurn(s)).toBe(1)
    s = ok(R.drop(s, 2))
    expect(R.isActive(s, 2)).toBe(false)
    expect(R.seatOnTurn(s)).toBe(1)
    s = ok(R.skip(s))
    expect(R.seatOnTurn(s)).toBe(0)
    s = ok(R.apply(s, { type: 'play', n: 5 }))
    expect(s.winner).toBe(0)
    expect(R.seatOnTurn(s)).toBeNull()
    expect(R.apply(s, { type: 'draw' }).ok).toBe(false)
  })

  it('ends when one active seat remains', () => {
    const s = ok(R.drop(R.init({ target: 10 }, 2, seed), 0))
    expect(s.winner).toBe(1)
    expect(R.drop(s, 1).ok).toBe(false)
  })

  it('hashes deterministically and distinguishes states', () => {
    const a = R.init({ target: 10 }, 3, seed)
    expect(R.stateHash(a)).toBe(R.stateHash(R.init({ target: 10 }, 3, seed)))
    expect(R.stateHash(a)).not.toBe(R.stateHash(ok(R.apply(a, { type: 'draw' }))))
  })
})
