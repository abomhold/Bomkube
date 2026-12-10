// An in-memory network with programmable delay, loss, duplication,
// reordering (from random delays), partitions and peers going offline.

import type { SignedEvent } from '../log/event'
import type { Clock, Rng } from './clock'

export interface LinkConfig {
  /** Milliseconds. Each message gets a uniform delay in [minDelay, maxDelay]. */
  minDelay: number
  maxDelay: number
  /** Probability a message is lost. */
  loss: number
  /** Probability a message is delivered twice. */
  duplicate: number
}

export type Msg =
  | { type: 'event'; event: SignedEvent }
  /** Ephemeral: "I am at this tip". Doubles as the acknowledgement that starts turn timers. */
  | { type: 'presence'; tip: string }
  /** Anti-entropy: everything the sender holds. */
  | { type: 'sync'; events: SignedEvent[] }

export type Handler = (from: number, msg: Msg) => void

export class Network {
  private handlers: Handler[] = []
  private linkListeners: (() => void)[] = []
  private groups: readonly number[] | null = null
  private offline = new Set<number>()
  sent = 0

  constructor(
    private readonly clock: Clock,
    private readonly rng: Rng,
    public link: LinkConfig,
  ) {}

  attach(id: number, handler: Handler): void {
    this.handlers[id] = handler
  }

  /** Called whenever reachability changes, so peers can sync. */
  onLinkChange(fn: () => void): void {
    this.linkListeners.push(fn)
  }

  get size(): number {
    return this.handlers.length
  }

  canReach(a: number, b: number): boolean {
    if (this.offline.has(a) || this.offline.has(b)) return false
    return this.groups === null || this.groups[a] === this.groups[b]
  }

  isOnline(id: number): boolean {
    return !this.offline.has(id)
  }

  groupOf(id: number): number {
    return this.groups?.[id] ?? 0
  }

  /** `groups[i]` is peer i's side of the split; null heals it. */
  setGroups(groups: readonly number[] | null): void {
    this.groups = groups
    this.changed()
  }

  setOnline(id: number, online: boolean): void {
    if (online) this.offline.delete(id)
    else this.offline.add(id)
    this.changed()
  }

  send(from: number, to: number, msg: Msg, link: LinkConfig = this.link): void {
    if (from === to || !this.canReach(from, to)) return
    const copies = this.rng.chance(link.duplicate) ? 2 : 1
    for (let i = 0; i < copies; i++) {
      if (this.rng.chance(link.loss)) continue
      this.sent++
      this.clock.after(this.rng.int(link.minDelay, link.maxDelay), () => {
        // A message in flight when the link goes down is lost.
        if (this.canReach(from, to)) this.handlers[to]?.(from, msg)
      })
    }
  }

  broadcast(from: number, msg: Msg, except = -1): void {
    for (let to = 0; to < this.handlers.length; to++) if (to !== except) this.send(from, to, msg)
  }

  private changed(): void {
    for (const fn of this.linkListeners) fn()
  }
}
