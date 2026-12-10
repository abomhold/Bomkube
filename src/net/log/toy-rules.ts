// A tiny stand-in for the real engine, so the log and the simulator can be
// built and tested before src/engine exists. It has the same shape as the
// real game where the log cares: a fixed turn order, seats that can be
// dropped, a game that can end, and a state hash.
//
// The game: on your turn, add 1..9 to your score or draw (add nothing).
// First to `target` wins. A skip counts as a draw.

import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import type { GameRules, RulesResult, Seat } from './rules'

export interface ToyConfig {
  target: number
  /** Optional, to exercise "this config can't seat that many": a genesis with more seats is invalid. */
  maxSeats?: number
}

export interface ToyState {
  readonly seats: number
  readonly target: number
  readonly active: readonly boolean[]
  readonly turn: Seat | null
  readonly turnNo: number
  readonly scores: readonly number[]
  readonly winner: Seat | null
}

export type ToyMove = { type: 'play'; n: number } | { type: 'draw' }

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

function nextActive(active: readonly boolean[], from: Seat): Seat {
  for (let i = 1; i <= active.length; i++) {
    const s = (from + i) % active.length
    if (active[s]) return s
  }
  return from
}

function advance(state: ToyState, scores: readonly number[]): ToyState {
  const turn = state.turn as Seat
  const winner = scores[turn]! >= state.target ? turn : null
  return {
    ...state,
    scores,
    turnNo: state.turnNo + 1,
    winner,
    turn: winner === null ? nextActive(state.active, turn) : null,
  }
}

export const toyRules: GameRules<ToyConfig, ToyState, ToyMove> = {
  parseConfig(raw, seatCount) {
    if (!isRecord(raw)) return null
    const t = raw.target
    if (!Number.isSafeInteger(t) || (t as number) <= 0) return null
    if (raw.maxSeats === undefined) return { target: t as number }
    const m = raw.maxSeats
    if (!Number.isSafeInteger(m) || (m as number) < seatCount) return null
    return { target: t as number, maxSeats: m as number }
  },

  parseMove(raw) {
    if (!isRecord(raw)) return null
    if (raw.type === 'draw' && Object.keys(raw).length === 1) return { type: 'draw' }
    if (raw.type === 'play' && Object.keys(raw).length === 2) {
      const n = raw.n
      if (Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 9) return { type: 'play', n: n as number }
    }
    return null
  },

  init(config, seatCount, seed): RulesResult<ToyState> {
    if (!/^[0-9a-f]{64}$/.test(seed)) return { ok: false, error: 'seed must be 64 hex characters' }
    const first = Number.parseInt(seed.slice(0, 8), 16) % seatCount
    return {
      ok: true,
      state: {
        seats: seatCount,
        target: config.target,
        active: new Array<boolean>(seatCount).fill(true),
        turn: first,
        turnNo: 0,
        scores: new Array<number>(seatCount).fill(0),
        winner: null,
      },
    }
  },

  seatOnTurn: (state) => state.turn,

  isActive: (state, seat) => state.active[seat] === true,

  apply(state, move): RulesResult<ToyState> {
    if (state.turn === null) return { ok: false, error: 'game over' }
    const scores = [...state.scores]
    if (move.type === 'play') scores[state.turn] = scores[state.turn]! + move.n
    return { ok: true, state: advance(state, scores) }
  },

  skip(state) {
    if (state.turn === null) return { ok: false, error: 'game over' }
    const scores = [...state.scores]
    return { ok: true, state: advance(state, scores) }
  },

  drop(state, seat) {
    if (state.turn === null) return { ok: false, error: 'game over' }
    if (!state.active[seat]) return { ok: false, error: 'seat already dropped' }
    const active = state.active.map((a, s) => a && s !== seat)
    const left = active.filter(Boolean).length
    const scores = [...state.scores]
    const winner = left === 1 ? active.indexOf(true) : null
    const turn = winner !== null ? null : state.turn === seat ? nextActive(active, seat) : state.turn
    return { ok: true, state: { ...state, active, scores, winner, turn, turnNo: state.turnNo + 1 } }
  },

  stateHash(state) {
    const canon = JSON.stringify([
      state.seats,
      state.target,
      state.active,
      state.turn,
      state.turnNo,
      state.scores,
      state.winner,
    ])
    return bytesToHex(sha256(utf8ToBytes(canon)))
  },
}
