// The real engine behind the move log's GameRules seam. See docs/net.md ("The engine behind the log").
//
// The log hands over untrusted JSON (a config, a move) and a hex seed; the engine wants checked
// values and bytes. Everything about the game itself stays in src/engine.

import { hexToBytes } from '@noble/hashes/utils.js'
import {
  apply,
  type Config,
  checkConfig,
  type GameState,
  init,
  type Move,
  type Outcome,
  seatOnTurn,
  stateHash,
} from '../../engine'
import type { GameRules, RulesResult } from './rules'

/** The moves a player signs. `skip` and `drop` come only from passed votes. */
export type PlayerMove = Extract<Move, { type: 'play' | 'draw' }>

function result(r: Outcome<GameState>): RulesResult<GameState> {
  return r.ok ? { ok: true, state: r.value } : { ok: false, error: `${r.error.code}: ${r.error.message}` }
}

const isTable = (x: unknown): x is number[][] =>
  Array.isArray(x) && x.every((set) => Array.isArray(set) && set.every((id) => Number.isSafeInteger(id)))

export const engineRules: GameRules<Config, GameState, PlayerMove> = {
  parseConfig(raw, seatCount) {
    const r = checkConfig(raw as Config, seatCount) // checks every field, whatever `raw` is
    return r.ok ? r.value : null
  },

  parseMove(raw) {
    if (typeof raw !== 'object' || raw === null) return null
    const { type, table, ...rest } = raw as Record<string, unknown>
    if (Object.keys(rest).length > 0) return null
    if (type === 'draw' && !('table' in raw)) return { type: 'draw' }
    if (type === 'play' && isTable(table)) return { type: 'play', table }
    return null
  },

  init(config, seatCount, seed) {
    if (!/^[0-9a-f]{64}$/.test(seed)) return { ok: false, error: 'bad-seed: seed must be 64 hex characters' }
    return result(init(config, seatCount, hexToBytes(seed)))
  },

  // The engine still names a seat after the game ends; the log needs to know nobody may move.
  seatOnTurn: (state) => (state.result ? null : seatOnTurn(state)),
  isActive: (state, seat) => state.active[seat] === true,
  apply: (state, move) => result(apply(state, move)),
  skip: (state) => result(apply(state, { type: 'skip' })),
  drop: (state, seat) => result(apply(state, { type: 'drop', seat })),
  stateHash,
}
