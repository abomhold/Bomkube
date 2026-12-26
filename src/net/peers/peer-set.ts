// The peers this device is connected to in a room: the first message, sync, forwarding and
// introductions. Rules: docs/net.md, "The first online build" › "Joining", "Wire messages",
// "Sync and forwarding" and "Introductions".
//
// Pure: channels, the clock and the WebRTC side of introductions come in through small
// interfaces, so the same code runs in the browser and on an in-memory network in tests.

import type { SignedEvent } from '../log/event'
import { checkMembershipProof, membershipProof } from '../room/room'
import { encodeWire, WIRE_VERSION, WireGuard, type WireMessage } from '../wire/wire'
import { eventBatches, haveMessages } from './batch'
import type { EventStore } from './store'

/** One open data channel to a peer, as the browser shell (or a test) provides it. */
export interface Channel {
  send(raw: string): void
  close(): void
}

/** What the shell calls back into for one channel. */
export interface LinkHandle {
  receive(raw: string): void
  /** The channel closed from the other side or the network. */
  closed(): void
}

/** The WebRTC side of an introduction, done by the browser shell. Codes are link codes (codec.ts). */
export interface Dialer {
  /** Start a connection to `to`; calls back with the request code. */
  request(to: string, done: (code: string) => void): void
  /** Answer a request from `from`; calls back with the welcome code. Opens the channel when accepted. */
  answer(from: string, code: string, done: (welcome: string) => void): void
  /** Finish the connection started by `request(to)`. The shell then calls `connect` with the channel. */
  accept(to: string, welcome: string): void
}

export interface Timer {
  after(ms: number, fn: () => void): void
}

export type CloseReason =
  'bad-proof' | 'no-hello' | 'wrong-key' | 'self' | 'duplicate' | 'other-version' | 'bad-messages' | 'closed'

export interface PeerSetOptions {
  /** The room secret, for the membership proof. */
  secret: Uint8Array
  /** This device's public key in the room. */
  key: string
  store: EventStore
  dialer: Dialer
  timer: Timer
  /** How long an introduced connection may take to open before this session gives up on it. */
  introTimeoutMs?: number
  /** A connection closed; `peer` is null when it closed before a valid hello. */
  onClose?(peer: string | null, reason: CloseReason, version?: number): void
  /** The set of connected peers changed. */
  onChange?(): void
}

type Msg<T extends WireMessage['t']> = Extract<WireMessage, { t: T }>

class Link {
  /** The peer's key, once its hello has passed. */
  remote: string | null = null
  /** The keys the peer said it is connected to, in its latest hello. */
  peers: readonly string[] = []
  /** Events the peer holds or has been sent; nothing in here is sent to it again. */
  readonly known = new Set<string>()
  readonly guard = new WireGuard()
  open = true

  constructor(
    readonly channel: Channel,
    readonly session: number,
    readonly expect: string | undefined,
  ) {}

  send(m: WireMessage): void {
    if (this.open) this.channel.send(encodeWire(m))
  }
}

/** A clean copy with only the event fields, so nothing a peer added travels further. */
function clean(e: SignedEvent): SignedEvent {
  const { id, pubkey, created_at, kind, tags, content, sig } = e
  return { id, pubkey, created_at, kind, tags: tags.map((t) => [...t]), content, sig }
}

const idOf = (raw: unknown): string | null =>
  typeof raw === 'object' && raw !== null && typeof (raw as { id?: unknown }).id === 'string'
    ? (raw as { id: string }).id
    : null

export class PeerSet {
  readonly key: string
  private readonly links = new Set<Link>()
  /** Keys this device sent an introduction request to, still waiting for the connection. */
  private readonly pending = new Set<string>()
  /** Keys whose introduced connection didn't open in time: not tried again this session. */
  private readonly gaveUp = new Set<string>()
  private readonly introTimeoutMs: number

  constructor(private readonly o: PeerSetOptions) {
    this.key = o.key
    this.introTimeoutMs = o.introTimeoutMs ?? 20_000
  }

  /** A new channel is open. `expectKey` is set when an introduction opened it. */
  connect(channel: Channel, sessionId: number, expectKey?: string): LinkHandle {
    const link = new Link(channel, sessionId >>> 0, expectKey)
    this.links.add(link)
    link.send(this.hello(link))
    return { receive: (raw) => this.receive(link, raw), closed: () => this.lost(link) }
  }

  /** Keys of the peers whose hello has passed, sorted. */
  peers(): string[] {
    return this.verified()
      .map((l) => l.remote as string)
      .sort()
  }

  /** This device's own new event: stored, then sent to everyone. */
  publish(e: SignedEvent): void {
    if (this.o.store.add(e) === 'new') this.forward([clean(e)], null)
  }

  private verified(): Link[] {
    return [...this.links].filter((l) => l.remote !== null)
  }

  private linkTo(key: string): Link | undefined {
    return this.verified().find((l) => l.remote === key)
  }

  private hello(link: Link): WireMessage {
    return {
      t: 'hello',
      v: WIRE_VERSION,
      key: this.key,
      proof: membershipProof(this.o.secret, link.session, this.key),
      tip: this.o.store.tip(),
      peers: this.peers(),
    }
  }

  private helloAll(): void {
    for (const l of this.verified()) l.send(this.hello(l))
  }

  private receive(link: Link, raw: string): void {
    if (!link.open) return
    const a = link.guard.receive(raw)
    if (a.action === 'drop') return
    if (a.action === 'close') {
      this.close(link, a.reason === 'other-version' ? 'other-version' : 'bad-messages', a.version)
      return
    }
    const m = a.msg
    if (link.remote === null) {
      if (m.t === 'hello') this.firstHello(link, m)
      else this.close(link, 'no-hello')
      return
    }
    if (m.t === 'hello') this.helloAgain(link, m)
    else if (m.t === 'have') this.have(link, m)
    else if (m.t === 'events') this.events(link, m)
    else this.intro(link, m)
  }

  /** Why a first hello can't be accepted, or null if it can. */
  private refuse(link: Link, m: Msg<'hello'>): CloseReason | null {
    if (!checkMembershipProof(this.o.secret, link.session, m.key, m.proof)) return 'bad-proof'
    if (m.key === this.key) return 'self'
    if (link.expect !== undefined && m.key !== link.expect) return 'wrong-key'
    if (this.linkTo(m.key)) return 'duplicate'
    return null
  }

  private firstHello(link: Link, m: Msg<'hello'>): void {
    const no = this.refuse(link, m)
    if (no !== null) {
      this.close(link, no)
      return
    }
    link.remote = m.key
    link.peers = m.peers
    this.pending.delete(m.key)
    for (const h of haveMessages(this.o.store.all().map((e) => e.id))) link.send(h)
    this.helloAll()
    this.introduce()
    this.o.onChange?.()
  }

  private helloAgain(link: Link, m: Msg<'hello'>): void {
    if (m.key !== link.remote) {
      this.close(link, 'wrong-key')
      return
    }
    if (!checkMembershipProof(this.o.secret, link.session, m.key, m.proof)) {
      this.close(link, 'bad-proof')
      return
    }
    link.peers = m.peers
    this.introduce()
  }

  private have(link: Link, m: Msg<'have'>): void {
    for (const id of m.ids) link.known.add(id)
    if (m.more) return
    const missing = this.o.store.all().filter((e) => !link.known.has(e.id))
    this.sendEvents(link, missing.map(clean))
  }

  private events(link: Link, m: Msg<'events'>): void {
    const fresh: SignedEvent[] = []
    for (const raw of m.events) {
      const r = this.o.store.add(raw)
      if (r === 'rejected') continue
      const id = idOf(raw)
      if (id !== null) link.known.add(id)
      if (r === 'new') fresh.push(clean(raw as SignedEvent))
    }
    if (fresh.length > 0) this.forward(fresh, link)
  }

  private forward(events: readonly SignedEvent[], except: Link | null): void {
    for (const l of this.verified()) if (l !== except) this.sendEvents(l, events)
  }

  private sendEvents(link: Link, events: readonly SignedEvent[]): void {
    const todo = events.filter((e) => !link.known.has(e.id))
    for (const e of todo) link.known.add(e.id)
    for (const b of eventBatches(todo)) link.send(b)
  }

  private intro(link: Link, m: Msg<'intro'>): void {
    if (m.to === this.key) {
      if (m.from === this.key) return
      if (m.step === 'request') {
        if (this.linkTo(m.from)) return
        this.o.dialer.answer(m.from, m.code, (welcome) =>
          link.send({ t: 'intro', to: m.from, from: this.key, step: 'welcome', code: welcome }),
        )
      } else if (this.pending.has(m.from)) {
        this.o.dialer.accept(m.from, m.code)
      }
      return
    }
    // Passing it on: only from the peer it names, and only to a peer this device is connected to.
    if (m.from !== link.remote) return
    this.linkTo(m.to)?.send(m)
  }

  /** For every key a peer lists that this device isn't connected to, the lower key of the pair starts. */
  private introduce(): void {
    for (const via of this.verified()) {
      for (const k of via.peers) {
        if (k === this.key || !(this.key < k) || this.linkTo(k) || this.pending.has(k) || this.gaveUp.has(k)) continue
        this.pending.add(k)
        this.o.dialer.request(k, (code) => {
          if (via.open) via.send({ t: 'intro', to: k, from: this.key, step: 'request', code })
          else this.pending.delete(k) // the go-between left; another may introduce us later
        })
        this.o.timer.after(this.introTimeoutMs, () => {
          if (this.pending.delete(k) && !this.linkTo(k)) this.gaveUp.add(k)
        })
      }
    }
  }

  /** Closes a connection this device decided to drop. */
  private close(link: Link, reason: CloseReason, version?: number): void {
    if (!link.open) return
    link.open = false
    this.links.delete(link)
    link.channel.close()
    this.o.onClose?.(link.remote, reason, version)
    if (link.remote !== null) this.changed()
  }

  /** The channel closed from outside. */
  private lost(link: Link): void {
    if (!link.open) return
    link.open = false
    this.links.delete(link)
    this.o.onClose?.(link.remote, 'closed')
    if (link.remote !== null) this.changed()
  }

  private changed(): void {
    this.helloAll()
    this.o.onChange?.()
  }
}
