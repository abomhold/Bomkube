// Tile-set sizing and config checks. See docs/engine.md ("Tile set" and "Scaling formula").

import { type Config, fail, type Outcome, ok } from './types'

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 10

/**
 * The default config for `players` seats: copies = max(2, ceil(P / 2)), jokers = 2 * (copies - 1).
 * Matches the standard (2–4) and six-player (5–6) editions and extends the same line to 10.
 * The max(2, …) keeps 2 players on the standard 106-tile set, as the table in docs/engine.md says;
 * ceil(2 / 2) alone would give a 52-tile set with no jokers.
 */
export function defaultConfig(players: number): Config {
  if (!Number.isInteger(players) || players < MIN_PLAYERS || players > MAX_PLAYERS) {
    throw new RangeError(`players must be an integer from ${MIN_PLAYERS} to ${MAX_PLAYERS}, got ${players}`)
  }
  const copies = Math.max(2, Math.ceil(players / 2))
  return {
    colours: 4,
    maxValue: 13,
    copies,
    jokers: 2 * (copies - 1),
    handSize: 14,
    openingPoints: 30,
    strictJoker: false,
    timeoutDraw: 1,
  }
}

/** Number of non-joker tiles. Joker IDs start here. */
export const normalCount = (c: Config): number => c.colours * c.maxValue * c.copies

/** T: total tiles in the set. */
export const tileCount = (c: Config): number => normalCount(c) + c.jokers

const isInt = (n: unknown, min: number, max: number): boolean =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max

/**
 * Checks a config, which may come from a lobby or another peer.
 * Bounds are generous but keep every count small enough for integer maths and a playable deal.
 */
export function checkConfig(c: Config, seatCount: number): Outcome<Config> {
  if (typeof c !== 'object' || c === null) return fail('bad-config', 'config must be an object')
  if (!isInt(c.colours, 1, 8)) return fail('bad-config', 'colours must be an integer from 1 to 8')
  if (!isInt(c.maxValue, 3, 50)) return fail('bad-config', 'maxValue must be an integer from 3 to 50')
  if (!isInt(c.copies, 1, 16)) return fail('bad-config', 'copies must be an integer from 1 to 16')
  if (!isInt(c.jokers, 0, 64)) return fail('bad-config', 'jokers must be an integer from 0 to 64')
  if (!isInt(c.handSize, 1, 64)) return fail('bad-config', 'handSize must be an integer from 1 to 64')
  if (!isInt(c.openingPoints, 0, 10_000)) return fail('bad-config', 'openingPoints must be an integer from 0')
  if (typeof c.strictJoker !== 'boolean') return fail('bad-config', 'strictJoker must be a boolean')
  if (c.strictJoker) return fail('bad-config', 'strictJoker is not supported yet')
  if (c.timeoutDraw !== 1 && c.timeoutDraw !== 3) return fail('bad-config', 'timeoutDraw must be 1 or 3')
  if (!isInt(seatCount, MIN_PLAYERS, MAX_PLAYERS)) {
    return fail('bad-seat-count', `seat count must be an integer from ${MIN_PLAYERS} to ${MAX_PLAYERS}`)
  }
  if (c.handSize * seatCount > tileCount(c)) {
    return fail('bad-config', `${seatCount} hands of ${c.handSize} need more than ${tileCount(c)} tiles`)
  }
  // Copy the known fields only, so stray properties never reach the state or its hash.
  return ok({
    colours: c.colours,
    maxValue: c.maxValue,
    copies: c.copies,
    jokers: c.jokers,
    handSize: c.handSize,
    openingPoints: c.openingPoints,
    strictJoker: c.strictJoker,
    timeoutDraw: c.timeoutDraw,
  })
}
