// Property tests over whole games: random seeds and player counts, the bot's legal moves, plus
// random drops, skips and junk moves from the network layer.

import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { activeCount, apply, seatOnTurn } from './apply'
import { botMove, findRackSets } from './bot'
import { defaultConfig, tileCount } from './config'
import { stateHash } from './hash'
import { canonicalSet } from './sets'
import { init } from './setup'
import { accountedTiles, B, C4, J0, K, O, R, t } from './testing'
import type { GameState, Move } from './types'

describe('findRackSets', () => {
  it('finds disjoint runs and groups, and uses a joker to finish a pair', () => {
    const rack = [t(R, 3), t(R, 4), t(R, 5), t(B, 9), t(O, 9), t(K, 9), t(B, 1), t(B, 2), J0]
    const sets = findRackSets(C4, rack)
    expect(sets.every((s) => canonicalSet(C4, s))).toBe(true)
    expect(sets.flat().sort((a, b) => a - b)).toEqual(rack.slice().sort((a, b) => a - b))
  })
})

const MAX_TURNS = 5000

interface Script {
  seed: Uint8Array
  players: number
  strictJoker: boolean
  openingPoints: number
  /** Per turn: 0–99. Under 3 drops a random active seat, under 6 skips, under 9 sends junk. */
  events: number[]
}

function junkMove(s: GameState, roll: number): Move {
  const rack = s.racks[seatOnTurn(s)]!
  switch (roll % 4) {
    case 0:
      return { type: 'play', table: [...s.table, rack.slice(0, 2)] }
    case 1:
      return { type: 'play', table: s.table.slice(1) }
    case 2:
      return { type: 'play', table: [...s.table, [rack[0]!, rack[0]!, rack[0]!]] }
    default:
      return { type: 'drop', seat: 99 }
  }
}

function run({ seed, players, events, strictJoker, openingPoints }: Script): { states: GameState[] } {
  const r = init({ ...defaultConfig(players), strictJoker, openingPoints }, players, seed)
  if (!r.ok) throw new Error(r.error.message)
  let s = r.value
  const states = [s]
  for (let turn = 0; !s.result; turn++) {
    if (turn > MAX_TURNS) throw new Error('game did not end')
    const roll = events[turn % events.length] ?? 99
    let move: Move = botMove(s)
    if (roll < 3 && activeCount(s) > 1) {
      const actives = s.order.filter((seat) => s.active[seat])
      move = { type: 'drop', seat: actives[roll % actives.length]! }
    } else if (roll < 6) {
      move = { type: 'skip' }
    } else if (roll < 9 && s.racks[seatOnTurn(s)]!.length > 0) {
      const before = stateHash(s)
      const bad = apply(s, junkMove(s, roll))
      expect(bad.ok).toBe(false)
      expect(stateHash(s)).toBe(before) // a rejected move changes nothing
    }
    const next = apply(s, move)
    if (!next.ok) throw new Error(`turn ${turn}: ${next.error.code}: ${next.error.message}`)
    s = next.value
    states.push(s)
  }
  return { states }
}

const scriptArb: fc.Arbitrary<Script> = fc.record({
  seed: fc.uint8Array({ minLength: 1, maxLength: 32 }),
  players: fc.integer({ min: 2, max: 10 }),
  strictJoker: fc.boolean(),
  openingPoints: fc.constantFrom(0, 30),
  events: fc.array(fc.integer({ min: 0, max: 99 }), { minLength: 1, maxLength: 50 }),
})

describe('random games', () => {
  it('AC-ENG-20, AC-ENG-26: always conserve every tile, keep the table valid, and end with zero-sum scores', async () => {
    await fc.assert(
      fc.property(scriptArb, (script) => {
        const { states } = run(script)
        const all = Array.from({ length: tileCount(states[0]!.config) }, (_, i) => i)
        for (const s of states) {
          expect(accountedTiles(s)).toEqual(all)
          for (const set of s.table) expect(canonicalSet(s.config, set)?.tiles).toEqual(set)
        }
        const end = states.at(-1)!.result!
        expect(end.scores.reduce((a, b) => a + b, 0)).toBe(0)
        expect(states.at(-1)!.active[end.winner]).toBe(true)
      }),
      { numRuns: 25 },
    )
  })

  it('AC-ENG-24: replay to the same hash', async () => {
    await fc.assert(
      fc.property(scriptArb, (script) => {
        const a = run(script).states.at(-1)!
        const b = run(script).states.at(-1)!
        expect(stateHash(a)).toBe(stateHash(b))
      }),
      { numRuns: 5 },
    )
  })

  it('sometimes end with a player going out', () => {
    // Guards against a bot (or engine) that can never finish a game by playing.
    const reasons = new Set<string>()
    for (let i = 0; i < 10; i++) {
      const { states } = run({
        seed: new Uint8Array([i]),
        players: 2,
        events: [99],
        strictJoker: false,
        openingPoints: 30,
      })
      reasons.add(states.at(-1)!.result!.reason)
    }
    expect(reasons).toContain('out')
  })
})
