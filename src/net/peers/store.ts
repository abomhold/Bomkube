// What the peer set needs from whatever holds the events: a game's History today, and later the
// room log that holds join events before a game starts.

import type { SignedEvent } from '../log/event'
import type { History } from '../log/history'

export interface EventStore {
  /** `new` if just learned (valid, or waiting for its parent), `known` if already held, else `rejected`. */
  add(raw: unknown): 'new' | 'known' | 'rejected'
  has(id: string): boolean
  /** Every event held, oldest first. */
  all(): readonly SignedEvent[]
  /** The winning tip's ID, for `hello`; null when there is nothing yet. */
  tip(): string | null
}

export function historyStore<C, S, M>(h: History<C, S, M>): EventStore {
  return {
    add(raw) {
      const r = h.add(raw)
      return r.status === 'added' || r.status === 'pending' ? 'new' : r.status === 'duplicate' ? 'known' : 'rejected'
    },
    has: (id) => h.hasEvent(id),
    all: () => h.allEvents(),
    tip: () => h.tip().id,
  }
}

/** A store that holds nothing, for a room before it has a log (the first online build, part 3). */
export function emptyStore(): EventStore {
  return { add: () => 'rejected', has: () => false, all: () => [], tip: () => null }
}
