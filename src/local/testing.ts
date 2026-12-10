// Test helpers for the local game: a clock that only moves when told to, and fixed seeds.

import type { LocalClock } from './source'

export interface FakeClock extends LocalClock {
  /** Runs everything due within `ms`, in time order, including work scheduled along the way. */
  advance(ms: number): void
  pending(): number
}

export function fakeClock(start = 1_000): FakeClock {
  let now = start
  let queue: Array<{ at: number; fn: () => void }> = []
  return {
    now: () => now,
    later: (fn, ms) => void queue.push({ at: now + ms, fn }),
    pending: () => queue.length,
    advance(ms) {
      const end = now + ms
      for (;;) {
        const due = queue.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0]
        if (!due) break
        queue = queue.filter((t) => t !== due)
        now = due.at
        due.fn()
      }
      now = end
    },
  }
}

export const seed = (n: number): Uint8Array => Uint8Array.from({ length: 16 }, (_, i) => (n * 31 + i * 7) & 0xff)
