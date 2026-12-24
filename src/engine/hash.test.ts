import { describe, expect, it } from 'vitest'
import { apply } from './apply'
import { botMove } from './bot'
import { defaultConfig } from './config'
import { serialise, stateHash } from './hash'
import { init } from './setup'
import type { GameState } from './types'

function playOut(seed: string, players: number, moves: number): GameState {
  const r = init(defaultConfig(players), players, new TextEncoder().encode(seed))
  if (!r.ok) throw new Error(r.error.message)
  let s = r.value
  for (let i = 0; i < moves && !s.result; i++) {
    const next = apply(s, botMove(s))
    if (!next.ok) throw new Error(next.error.message)
    s = next.value
  }
  return s
}

describe('stateHash', () => {
  it('AC-ENG-24: is the same for the same seed and moves, every run', () => {
    expect(stateHash(playOut('hash seed', 4, 60))).toBe(stateHash(playOut('hash seed', 4, 60)))
  })

  it('AC-ENG-24: changes with the seed and with every move', () => {
    const hashes = new Set([0, 1, 2, 3].map((n) => stateHash(playOut('hash seed', 4, n))))
    hashes.add(stateHash(playOut('other seed', 4, 0)))
    expect(hashes.size).toBe(5)
  })

  // A fixed vector: if this changes, peers on the old engine will disagree. Bump ENGINE_VERSION.
  it('AC-ENG-24: matches a fixed vector', () => {
    const s = playOut('vector', 2, 0)
    expect(s.order).toEqual(VECTOR.order)
    expect(s.racks[0]).toEqual(VECTOR.rack0)
    expect(stateHash(s)).toBe(VECTOR.hash)
  })

  it('AC-ENG-24: serialises only integers, booleans and arrays', () => {
    expect(serialise(playOut('hash seed', 3, 5))).toMatch(/^[[\]\d,a-z"-]+$/)
  })
})

// Cross-checked against an independent Python implementation of docs/engine.md (setup and serialisation).
const VECTOR = {
  order: [0, 1],
  rack0: [5, 19, 32, 33, 47, 48, 55, 56, 69, 70, 76, 84, 88, 92],
  hash: 'fa1de8a09cc4d3f28c2ac9b6480286e4a4f203452ea8a11127d70da55e6d302e',
}
