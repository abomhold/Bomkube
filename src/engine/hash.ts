// A fixed-order serialisation of the state and its SHA-256. See docs/engine.md ("State hash").
//
// Each logged move carries the hash of the state it produces, so a peer on a different engine
// version is caught on the first move. Changing anything here changes every hash: bump
// ENGINE_VERSION when you do.

import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import type { GameState } from './types'

export const ENGINE_VERSION = 1

/**
 * The state as a JSON array with a fixed field order. Only integers, booleans and arrays of them
 * appear, so JSON.stringify is deterministic across engines.
 */
export function serialise(s: GameState): string {
  const c = s.config
  return JSON.stringify([
    ENGINE_VERSION,
    [c.colours, c.maxValue, c.copies, c.jokers, c.handSize, c.openingPoints, c.strictJoker, c.timeoutDraw],
    s.order,
    s.active,
    s.pool,
    s.poolPos,
    s.racks,
    s.table,
    s.turnNo,
    s.turn,
    s.opened,
    s.passes,
    s.result ? [s.result.reason, s.result.winner, s.result.scores] : null,
  ])
}

/** Lowercase hex SHA-256 of `serialise(s)`. */
export const stateHash = (s: GameState): string => bytesToHex(sha256(utf8ToBytes(serialise(s))))
