// An in-memory network for the peer set's tests: channels with delays on the simulator's clock,
// links that can be cut, and a fake Dialer that "connects" two peer sets when an introduction
// completes. Not used by the app.

import { Clock, Rng } from '../sim/clock'
import type { Channel, Dialer, LinkHandle, PeerSet } from './peer-set'

export interface WireLog {
  /** Which connection carried it: a reconnection between the same two peers gets a new number. */
  wire: number
  from: string
  to: string
  raw: string
}

interface Wire {
  a: string
  b: string
  open: boolean
  close(): void
}

export class TestNet {
  readonly clock = new Clock()
  readonly rng: Rng
  /** Every message sent, for tests that count them. */
  readonly sent: WireLog[] = []
  /** Manual exchanges: connections made with `link`, not by an introduction. */
  manual = 0
  private readonly sets = new Map<string, PeerSet>()
  private readonly wires: Wire[] = []
  private readonly pending = new Map<string, { from: string; to: string; session: number }>()
  private nextSession = 1

  constructor(
    seed = 1,
    /** Milliseconds; each message waits a uniform time in [minDelay, maxDelay]. */
    public minDelay = 5,
    public maxDelay = 50,
    /** How long a fake WebRTC connection takes to open once the welcome is accepted. */
    public connectDelay = 100,
    /** Pairs that never manage a direct connection (both orders), e.g. strict NATs. */
    public blocked = new Set<string>(),
  ) {
    this.rng = new Rng(seed)
  }

  register(set: PeerSet): void {
    this.sets.set(set.key, set)
  }

  /** A fake dialer for the peer set with this key. Codes are opaque tokens. */
  dialer(key: string): Dialer {
    return {
      request: (to, done) => {
        const session = this.nextSession++
        this.pending.set(`p${session}`, { from: key, to, session })
        this.clock.after(1, () => done(`p${session}`))
      },
      answer: (from, code, done) => {
        const p = this.pending.get(code)
        if (!p || p.from !== from || p.to !== key) return
        this.clock.after(1, () => done(`w${p.session}`))
      },
      accept: (to, code) => {
        const p = this.pending.get(`p${code.slice(1)}`)
        if (!p || p.from !== key || p.to !== to || code !== `w${p.session}`) return
        this.pending.delete(`p${p.session}`)
        if (this.blocked.has(`${p.from}|${p.to}`) || this.blocked.has(`${p.to}|${p.from}`)) return
        this.clock.after(this.connectDelay, () => this.connect(p.from, p.to, p.session, true))
      },
    }
  }

  /** A manual request and welcome exchange between two peers (through the players' chat). */
  link(a: string, b: string): void {
    this.manual++
    this.connect(a, b, this.nextSession++, false)
  }

  /** Cuts every open connection between the two groups (or all of them). */
  cut(group?: readonly string[]): void {
    for (const w of this.wires) {
      if (!w.open) continue
      if (!group || group.includes(w.a) !== group.includes(w.b)) w.close()
    }
  }

  connected(a: string, b: string): boolean {
    return this.wires.some((w) => w.open && ((w.a === a && w.b === b) || (w.a === b && w.b === a)))
  }

  run(ms: number): void {
    this.clock.runUntil(this.clock.now + ms)
  }

  private connect(a: string, b: string, session: number, introduced: boolean): void {
    const sa = this.sets.get(a)
    const sb = this.sets.get(b)
    if (!sa || !sb) throw new Error('unknown peer')
    let ha: LinkHandle | undefined
    let hb: LinkHandle | undefined
    const wire: Wire = {
      a,
      b,
      open: true,
      close: () => {
        if (!wire.open) return
        wire.open = false
        ha?.closed()
        hb?.closed()
      },
    }
    const index = this.wires.push(wire) - 1
    // A data channel is reliable and ordered: random delays, but each direction stays first in, first out.
    const channel = (from: string, to: string, peer: () => LinkHandle | undefined): Channel => {
      let last = 0
      return {
        send: (raw) => {
          if (!wire.open) return
          this.sent.push({ wire: index, from, to, raw })
          last = Math.max(last, this.clock.now + this.rng.int(this.minDelay, this.maxDelay))
          this.clock.at(last, () => {
            if (wire.open) peer()?.receive(raw)
          })
        },
        close: () => this.clock.after(this.minDelay, () => wire.close()),
      }
    }
    ha = sa.connect(
      channel(a, b, () => hb),
      session,
      introduced ? b : undefined,
    )
    hb = sb.connect(
      channel(b, a, () => ha),
      session,
      introduced ? a : undefined,
    )
  }
}
