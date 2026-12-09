// Starting a game from a config, a seat count and a shared seed. See docs/engine.md ("Setup").

import { checkConfig, tileCount } from './config'
import { createStream, shuffle } from './random'
import { type Config, fail, type GameState, type Outcome, ok } from './types'

export const MAX_SEED_BYTES = 256

/**
 * Deals a new game. The same inputs give the same state on every peer.
 *
 * 1. Turn order: the seats, shuffled with the seeded stream.
 * 2. All tile IDs, shuffled with the same stream (continuing where step 1 stopped).
 * 3. Seat `order[s]` gets tiles `[s * handSize, (s + 1) * handSize)`.
 * 4. The rest is the pool.
 */
export function init(config: Config, seatCount: number, seed: Uint8Array): Outcome<GameState> {
  const checked = checkConfig(config, seatCount)
  if (!checked.ok) return checked
  const c = checked.value
  if (!(seed instanceof Uint8Array) || seed.length < 1 || seed.length > MAX_SEED_BYTES) {
    return fail('bad-seed', `seed must be 1 to ${MAX_SEED_BYTES} bytes`)
  }

  const stream = createStream(seed)
  const order = shuffle(
    stream,
    Array.from({ length: seatCount }, (_, i) => i),
  )
  const tiles = shuffle(
    stream,
    Array.from({ length: tileCount(c) }, (_, i) => i),
  )

  const racks: number[][] = Array.from({ length: seatCount }, () => [])
  order.forEach((seat, s) => {
    racks[seat] = tiles.slice(s * c.handSize, (s + 1) * c.handSize).sort((a, b) => a - b)
  })

  return ok({
    config: c,
    order,
    active: Array(seatCount).fill(true),
    pool: tiles.slice(seatCount * c.handSize),
    poolPos: 0,
    racks,
    table: [],
    turnNo: 0,
    turn: 0,
    opened: Array(seatCount).fill(false),
    passes: 0,
  })
}
