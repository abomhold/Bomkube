// Everything a room syncs (net.md, "The room log" and "Playing again"): `join` and `again` events,
// the geneses of its games, and their moves and votes, behind the peer set's EventStore. Events come
// from anyone, in any order, more than once; each is checked before it counts, and one that may
// become valid once others arrive waits instead of being refused.

import { type GenesisContent, parseContent } from '../log/content'
import { type Crypto, GAME_KIND, parseEvent, type SignedEvent } from '../log/event'
import { History } from '../log/history'
import type { GameRules } from '../log/rules'
import type { EventStore } from '../peers/store'
import { parseAgain } from './again'
import { parseJoin } from './join'
import type { Member } from './start'

/** Moves held for a game whose genesis hasn't arrived, and geneses held for their conditions. */
export const MAX_WAITING_FOR_GENESIS = 4096
/** `again` taps held, in all (a room plays a handful of games). */
export const MAX_AGAINS = 4096

const earlier = (a: SignedEvent, b: SignedEvent) =>
  a.created_at < b.created_at || (a.created_at === b.created_at && a.id < b.id)
const byTime = (a: SignedEvent, b: SignedEvent) => (earlier(a, b) ? -1 : 1)

type Verdict = 'accept' | 'wait' | 'reject'

export class RoomLog<C, S, M> implements EventStore {
  private readonly joins: SignedEvent[] = []
  private readonly agains: SignedEvent[] = []
  /** Geneses without `after`, by the creator: each begins a run of games. */
  private readonly fresh: SignedEvent[] = []
  /** Accepted geneses with `after`, by the game they follow. */
  private readonly next = new Map<string, SignedEvent[]>()
  /** Geneses with `after` that may become valid once more events arrive. */
  private pendingGeneses: { e: SignedEvent; c: GenesisContent }[] = []
  private readonly histories = new Map<string, History<C, S, M>>()
  private readonly waiting = new Map<string, SignedEvent[]>()
  private waitingCount = 0
  private readonly ids = new Set<string>()
  private readonly listeners = new Set<() => void>()

  constructor(
    private readonly rules: GameRules<C, S, M>,
    private readonly crypto: Crypto,
    /** The creator's key from the room link: the only one whose Start counts. */
    readonly creator: string,
  ) {}

  add(raw: unknown): 'new' | 'known' | 'rejected' {
    const r = this.take(raw)
    if (r === 'new') {
      this.retryPending()
      for (const fn of [...this.listeners]) fn()
    }
    return r
  }

  has(id: string): boolean {
    return this.ids.has(id) || [...this.histories.values()].some((h) => h.hasEvent(id))
  }

  /** Joins, taps and geneses oldest first, then each game's events, then what is waiting. */
  all(): readonly SignedEvent[] {
    const geneses = [...this.fresh, ...[...this.next.values()].flat()].sort(byTime)
    const out = [...[...this.joins].sort(byTime), ...[...this.agains].sort(byTime), ...geneses]
    for (const h of this.histories.values()) out.push(...h.allEvents().slice(1))
    out.push(...this.pendingGeneses.map((p) => p.e))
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
      .sort(([, a], [, b]) => byTime(a, b))
      .map(([key]) => ({ key, name: latest.get(key)?.name ?? '' }))
  }

  /**
   * The room's run of games: from the latest Start by the creator, each game's next is the accepted
   * genesis that follows it with the lowest ID.
   */
  games(): History<C, S, M>[] {
    let start: SignedEvent | undefined
    for (const g of this.fresh) if (!start || earlier(start, g)) start = g
    const out: History<C, S, M>[] = []
    let cur = start ? this.histories.get(start.id) : undefined
    while (cur && out.length < 10_000) {
      out.push(cur)
      const after = this.next.get(cur.game) ?? []
      const low = after.reduce<SignedEvent | undefined>((m, e) => (!m || e.id < m.id ? e : m), undefined)
      cur = low ? this.histories.get(low.id) : undefined
    }
    return out
  }

  /** The newest game in the room's run, the one the room shows. */
  game(): History<C, S, M> | null {
    return this.games().at(-1) ?? null
  }

  /** True once nobody may move in the game. */
  finished(h: History<C, S, M>): boolean {
    return this.rules.seatOnTurn(h.tip().state) === null
  }

  /** Seats of a game that tapped Play again after it, in seat order. */
  taps(gameId: string): string[] {
    const h = this.histories.get(gameId)
    if (!h) return []
    const tapped = new Set(this.agains.filter((e) => parseAgain(e)?.after === gameId).map((e) => e.pubkey))
    return h.tip().keys.filter((k) => tapped.has(k))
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
    if (parseAgain(e)) {
      if (this.agains.length >= MAX_AGAINS) return 'rejected'
      this.ids.add(e.id)
      this.agains.push(e)
      return 'new'
    }
    const c = parseContent(e.content)
    if (!c) return 'rejected'
    if (c.t === 'genesis') return this.genesis(e, c)
    const h = this.histories.get(c.game)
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

  private genesis(e: SignedEvent, c: GenesisContent): 'new' | 'rejected' {
    if (c.after === undefined) {
      if (e.pubkey !== this.creator) return 'rejected'
      if (!this.adopt(e)) return 'rejected'
      this.fresh.push(e)
      return 'new'
    }
    const v = this.judge(e, c)
    if (v === 'reject') return 'rejected'
    if (v === 'wait') {
      if (this.waitingCount >= MAX_WAITING_FOR_GENESIS) return 'rejected'
      this.pendingGeneses.push({ e, c })
      this.waitingCount++
      this.ids.add(e.id)
      return 'new'
    }
    return this.follow(e, c.after) ? 'new' : 'rejected'
  }

  /** Whether a genesis with `after` is the next game, may become it, or never can. */
  private judge(e: SignedEvent, c: GenesisContent): Verdict {
    const prev = c.after === undefined ? undefined : this.histories.get(c.after)
    if (!prev) return 'wait'
    const seats = prev.tip().keys
    if (!seats.includes(e.pubkey) || c.seats.some((k) => !seats.includes(k))) return 'reject'
    if (!this.finished(prev)) return 'wait'
    const taps = this.taps(prev.game)
    if (!taps.includes(e.pubkey) || c.seats.some((k) => !taps.includes(k))) return 'wait'
    return 'accept'
  }

  private follow(e: SignedEvent, after: string): boolean {
    if (!this.adopt(e)) return false
    this.next.set(after, [...(this.next.get(after) ?? []), e])
    return true
  }

  /** Builds the game's History and gives it the moves that were waiting for it. */
  private adopt(e: SignedEvent): boolean {
    let h: History<C, S, M>
    try {
      h = new History(this.rules, this.crypto, e)
    } catch {
      return false
    }
    this.ids.add(e.id)
    this.histories.set(e.id, h)
    const held = this.waiting.get(e.id) ?? []
    this.waiting.delete(e.id)
    this.waitingCount -= held.length
    for (const w of held) {
      this.ids.delete(w.id)
      h.add(w)
    }
    return true
  }

  /** Looks again at the geneses that were waiting, until nothing changes. */
  private retryPending(): void {
    for (let changed = true; changed; ) {
      changed = false
      for (const p of [...this.pendingGeneses]) {
        const v = this.judge(p.e, p.c)
        if (v === 'wait') continue
        this.pendingGeneses = this.pendingGeneses.filter((x) => x !== p)
        this.waitingCount--
        this.ids.delete(p.e.id)
        if (v === 'accept' && p.c.after !== undefined) this.follow(p.e, p.c.after)
        changed = true
      }
    }
  }
}
