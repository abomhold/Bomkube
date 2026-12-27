// Everything a room syncs (net.md, "The room log"): `join` events, the creator's genesis, and the
// moves and votes of its game, behind the peer set's EventStore. Events come from anyone, in any
// order, more than once; each is checked before it counts.

import { parseContent } from '../log/content'
import { type Crypto, GAME_KIND, parseEvent, type SignedEvent } from '../log/event'
import { History } from '../log/history'
import type { GameRules } from '../log/rules'
import type { EventStore } from '../peers/store'
import { parseJoin } from './join'
import type { Member } from './start'

/** Moves held for a game whose genesis hasn't arrived. */
export const MAX_WAITING_FOR_GENESIS = 4096

const earlier = (a: SignedEvent, b: SignedEvent) =>
  a.created_at < b.created_at || (a.created_at === b.created_at && a.id < b.id)

export class RoomLog<C, S, M> implements EventStore {
  private readonly joins: SignedEvent[] = []
  private readonly geneses: SignedEvent[] = []
  private readonly games = new Map<string, History<C, S, M>>()
  private readonly waiting = new Map<string, SignedEvent[]>()
  private waitingCount = 0
  private readonly ids = new Set<string>()
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly rules: GameRules<C, S, M>,
    private readonly crypto: Crypto,
    /** The creator's key from the room link: the only one whose genesis counts. */
    readonly creator: string,
  ) {}

  add(raw: unknown): 'new' | 'known' | 'rejected' {
    const r = this.take(raw)
    if (r === 'new') for (const fn of [...this.listeners]) fn()
    return r
  }

  has(id: string): boolean {
    return this.ids.has(id) || [...this.games.values()].some((h) => h.hasEvent(id))
  }

  /** Joins, then the geneses, then each game's events, then moves still waiting for a genesis. */
  all(): readonly SignedEvent[] {
    const order = (a: SignedEvent, b: SignedEvent) => (earlier(a, b) ? -1 : 1)
    const out = [...this.joins].sort(order).concat([...this.geneses].sort(order))
    for (const h of this.games.values()) out.push(...h.allEvents().slice(1))
    for (const w of this.waiting.values()) out.push(...w)
    return out
  }

  tip(): string | null {
    return this.game()?.tip().id ?? null
  }

  /** Every key with a join, in the order of its first one, under the name in its latest one. */
  members(): Member[] {
    const first = new Map<string, SignedEvent>()
    const latest = new Map<string, { e: SignedEvent; name: string }>()
    for (const e of this.joins) {
      const name = parseJoin(e)?.name
      if (name === undefined) continue
      const f = first.get(e.pubkey)
      if (!f || earlier(e, f)) first.set(e.pubkey, e)
      const l = latest.get(e.pubkey)
      if (!l || earlier(l.e, e)) latest.set(e.pubkey, { e, name })
    }
    return [...first.entries()]
      .sort(([, a], [, b]) => (earlier(a, b) ? -1 : 1))
      .map(([key]) => ({ key, name: latest.get(key)?.name ?? '' }))
  }

  /** The room's game: the earliest genesis by the creator. */
  game(): History<C, S, M> | null {
    let best: SignedEvent | undefined
    for (const g of this.geneses) if (!best || earlier(g, best)) best = g
    return best ? (this.games.get(best.id) ?? null) : null
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private take(raw: unknown): 'new' | 'known' | 'rejected' {
    const e = parseEvent(raw)
    if (!e || e.kind !== GAME_KIND) return 'rejected'
    if (this.has(e.id)) return 'known'
    if (!this.crypto.verify(e)) return 'rejected'
    if (parseJoin(e)) {
      this.ids.add(e.id)
      this.joins.push(e)
      return 'new'
    }
    const c = parseContent(e.content)
    if (!c) return 'rejected'
    if (c.t === 'genesis') {
      if (e.pubkey !== this.creator) return 'rejected'
      let h: History<C, S, M>
      try {
        h = new History(this.rules, this.crypto, e)
      } catch {
        return 'rejected'
      }
      this.ids.add(e.id)
      this.geneses.push(e)
      this.games.set(e.id, h)
      const held = this.waiting.get(e.id) ?? []
      this.waiting.delete(e.id)
      this.waitingCount -= held.length
      for (const w of held) {
        this.ids.delete(w.id)
        h.add(w)
      }
      return 'new'
    }
    const h = this.games.get(c.game)
    if (h) {
      const r = h.add(e)
      return r.status === 'added' || r.status === 'pending' ? 'new' : r.status === 'duplicate' ? 'known' : 'rejected'
    }
    if (this.waitingCount >= MAX_WAITING_FOR_GENESIS) return 'rejected'
    this.waiting.set(c.game, [...(this.waiting.get(c.game) ?? []), e])
    this.waitingCount++
    this.ids.add(e.id)
    return 'new'
  }
}
