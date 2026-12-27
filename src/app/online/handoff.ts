// Handing a link opened in a new tab to this browser's room tab (docs/net.md, "The browser shell").
// Over a BroadcastChannel, and also left in storage for a room tab that is asleep and checks when
// it wakes. Messages come from other tabs and carry codes from links, so they are checked on arrival.

import { z } from 'zod'
import type { Timer } from '../../net/peers/peer-set'
import type { KeyValue } from './identity'

export interface PendingStore extends KeyValue {
  removeItem(key: string): void
}

/** What a new tab sends to the room tab. */
export type Handoff =
  { t: 'request'; secret: string; code: string; name: string } | { t: 'welcome'; secret: string; code: string }

/** What the room tab sends back: the welcome it made for a request, or that it took a welcome. */
export type HandoffReply = { t: 'answer'; code: string } | { t: 'ack' }

export interface Bus {
  post(msg: unknown): void
  listen(fn: (msg: unknown) => void): () => void
  close(): void
}

export function broadcastBus(name: string): Bus {
  const bc = new BroadcastChannel(name)
  return {
    post: (msg) => bc.postMessage(msg),
    listen: (fn) => {
      const on = (e: MessageEvent) => fn(e.data)
      bc.addEventListener('message', on)
      return () => bc.removeEventListener('message', on)
    },
    close: () => bc.close(),
  }
}

/** The channel for a room's tabs, named after the room code (the lock has the same name). */
export const roomChannel = (roomCode: string) => `bomkube-room-${roomCode}`

/** How long a link left in storage stays good: as long as a join request. */
export const PENDING_MS = 10 * 60 * 1000

const hex32 = z.string().regex(/^[0-9a-f]{32}$/)
const code = z.string().min(1).max(4096)
const id = z.string().min(1).max(64)
const inbound = z.discriminatedUnion('t', [
  z.strictObject({ t: z.literal('request'), id, secret: hex32, code, name: z.string().max(200) }),
  z.strictObject({ t: z.literal('welcome'), id, secret: hex32, code }),
])
const outbound = z.discriminatedUnion('t', [
  z.strictObject({ t: z.literal('answer'), id, code }),
  z.strictObject({ t: z.literal('ack'), id }),
])
const stored = z.strictObject({ msg: inbound, at: z.number() })

const pendingKey = (secret: string) => `bomkube:handoff:${secret}`

/**
 * New-tab side: sends the link to the room tab and waits `waitMs` for its reply. Null if nobody
 * answered; the link then stays in storage for a room tab that wakes up later.
 */
export function handOff(
  bus: Bus,
  store: PendingStore,
  timer: Timer,
  msg: Handoff,
  waitMs = 2000,
  now: () => number = Date.now,
): Promise<HandoffReply | null> {
  const msgId = `${now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  const full = { ...msg, id: msgId }
  store.setItem(pendingKey(msg.secret), JSON.stringify({ msg: full, at: now() }))
  return new Promise((resolve) => {
    let done = false
    const finish = (r: HandoffReply | null) => {
      if (done) return
      done = true
      stop()
      resolve(r)
    }
    const stop = bus.listen((raw) => {
      const r = outbound.safeParse(raw)
      if (!r.success || r.data.id !== msgId) return
      finish(r.data.t === 'answer' ? { t: 'answer', code: r.data.code } : { t: 'ack' })
    })
    bus.post(full)
    timer.after(waitMs, () => finish(null))
  })
}

export function clearPending(store: PendingStore, secret: string): void {
  store.removeItem(pendingKey(secret))
}

/** Takes the pending link out of storage, for a new tab that may become the room tab itself. */
export function takePending(store: PendingStore, secret: string): string | null {
  const raw = store.getItem(pendingKey(secret))
  clearPending(store, secret)
  return raw
}

/** Puts back what `takePending` took, when the new tab couldn't become the room tab after all. */
export function putPending(store: PendingStore, secret: string, raw: string): void {
  store.setItem(pendingKey(secret), raw)
}

export interface HandoffHandlers {
  /** A join request; resolves to the welcome code, or null if it can't be answered. `late` if it waited in storage. */
  request(code: string, name: string, late: boolean): Promise<string | null>
  /** A welcome; true if it matched a request this tab made. */
  welcome(code: string): boolean | Promise<boolean>
}

/** Room-tab side: answers links handed over by new tabs of this browser for this room. */
export class HandoffServer {
  private readonly seen = new Set<string>()
  private readonly stop: () => void

  constructor(
    private readonly bus: Bus,
    private readonly store: PendingStore,
    private readonly secret: string,
    private readonly handlers: HandoffHandlers,
    private readonly now: () => number = Date.now,
  ) {
    this.stop = bus.listen((raw) => this.take(raw, false))
  }

  /** Looks for a link left in storage while this tab was asleep. */
  check(): void {
    const raw = this.store.getItem(pendingKey(this.secret))
    if (raw === null) return
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      parsed = null
    }
    const p = stored.safeParse(parsed)
    if (!p.success || this.now() - p.data.at > PENDING_MS) {
      clearPending(this.store, this.secret)
      return
    }
    this.take(p.data.msg, true)
  }

  close(): void {
    this.stop()
    this.bus.close()
  }

  private take(raw: unknown, late: boolean): void {
    const r = inbound.safeParse(raw)
    if (!r.success || r.data.secret !== this.secret || this.seen.has(r.data.id)) return
    const m = r.data
    this.seen.add(m.id)
    clearPending(this.store, this.secret)
    if (m.t === 'welcome') {
      void Promise.resolve(this.handlers.welcome(m.code)).then((ok) => ok && this.bus.post({ t: 'ack', id: m.id }))
      return
    }
    void this.handlers.request(m.code, m.name, late).then((welcome) => {
      if (welcome !== null) this.bus.post({ t: 'answer', id: m.id, code: welcome })
    })
  }
}
