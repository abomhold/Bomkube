import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { describe, expect, it } from 'vitest'
import type { SignedEvent } from '../log/event'
import { type GameHistory, moveOn, playOrDraw, type Table, table, voteOn } from '../log/testkit'
import { membershipProof } from '../room/room'
import { encodeWire, MAX_BATCH_EVENTS, type WireMessage } from '../wire/wire'
import { type Channel, type CloseReason, PeerSet } from './peer-set'
import { historyStore } from './store'
import { TestNet } from './testnet'

const SECRET = new Uint8Array(16).fill(9)
const keyOf = (i: number) => bytesToHex(sha256(utf8ToBytes(`peer ${i}`)))
const runs = Number(process.env.SIM_RUNS ?? 8)

interface Peer {
  key: string
  h: GameHistory
  set: PeerSet
  closes: { peer: string | null; reason: CloseReason; version?: number }[]
}

function setup(n: number, net: TestNet, t: Table = table(4), first = 0): Peer[] {
  return Array.from({ length: n }, (_, j) => {
    const key = keyOf(first + j)
    const h = t.history()
    const closes: Peer['closes'] = []
    const set = new PeerSet({
      secret: SECRET,
      key,
      store: historyStore(h),
      dialer: net.dialer(key),
      timer: net.clock,
      onClose: (peer, reason, version) => closes.push({ peer, reason, ...(version === undefined ? {} : { version }) }),
    })
    net.register(set)
    return { key, h, set, closes }
  })
}

/** Extends `h` by `n` moves of whoever is on turn; returns the new events. */
function grow(t: Table, h: GameHistory, n: number): SignedEvent[] {
  const out: SignedEvent[] = []
  for (let i = 0; i < n && h.tip().state.result === undefined; i++) {
    const tip = h.tip()
    const e = moveOn(t, tip, playOrDraw(tip.state))
    expect(h.add(e).status).toBe('added')
    out.push(e)
  }
  return out
}

const ids = (h: GameHistory) =>
  h
    .allEvents()
    .map((e) => e.id)
    .sort()
const messages = (net: TestNet) => net.sent.map((s) => ({ ...s, msg: JSON.parse(s.raw) as WireMessage }))

/** Fails if any connection carried the same event in the same direction twice. */
function expectNoRepeats(net: TestNet, label = ''): void {
  const seen = new Set<string>()
  for (const m of messages(net)) {
    if (m.msg.t !== 'events') continue
    for (const raw of m.msg.events) {
      const id = `${m.wire}:${m.from}>${m.to}>${(raw as { id: string }).id}`
      expect(seen.has(id), `${label} ${id}`).toBe(false)
      seen.add(id)
    }
  }
}

describe('sync', () => {
  it('AC-NET-40: two peers with different parts of a log end up with the same events, in batches of at most 32 events and 60 KB', () => {
    const t = table(4)
    const net = new TestNet(1)
    const [a, b] = setup(2, net, t) as [Peer, Peer]
    const common = grow(t, a.h, 10)
    for (const e of common) b.h.add(e)
    grow(t, a.h, 60)
    const vote = voteOn(t, b.h.tip().id, 0, 'skip', 0)
    b.h.add(vote)
    expect(ids(a.h)).not.toEqual(ids(b.h))

    net.link(a.key, b.key)
    net.run(10_000)

    expect(ids(a.h)).toEqual(ids(b.h))
    expect(ids(a.h)).toContain(vote.id)
    const batches = messages(net).filter((m) => m.msg.t === 'events')
    expect(batches.length).toBeGreaterThan(1)
    for (const m of batches) {
      expect(m.msg.t === 'events' && m.msg.events.length).toBeLessThanOrEqual(MAX_BATCH_EVENTS)
      expect(new TextEncoder().encode(m.raw).length).toBeLessThanOrEqual(60 * 1024)
    }
  })

  it('AC-NET-41: a new event reaches every peer through others, and no connection carries the same event twice', () => {
    const t = table(4)
    // A line A-B-C-D: direct connections between the others never open.
    const keys = [0, 1, 2, 3].map(keyOf)
    const blocked = new Set<string>()
    for (const x of keys)
      for (const y of keys) if (Math.abs(keys.indexOf(x) - keys.indexOf(y)) > 1) blocked.add(`${x}|${y}`)
    const net = new TestNet(2, 5, 50, 100, blocked)
    const [a, b, c, d] = setup(4, net, t) as [Peer, Peer, Peer, Peer]
    net.link(a.key, b.key)
    net.link(b.key, c.key)
    net.link(c.key, d.key)
    net.run(30_000)

    const e = moveOn(t, a.h.tip(), playOrDraw(a.h.tip().state))
    a.set.publish(e)
    expect(a.h.hasEvent(e.id)).toBe(true)
    net.run(5_000)
    for (const p of [b, c, d]) expect(p.h.hasEvent(e.id)).toBe(true)

    expectNoRepeats(net)
  })

  it('AC-NET-41, AC-NET-42: under delays, cuts and reconnects, peers that end up connected hold the same events and the same chain, and no connection carries an event twice', () => {
    for (let run = 0; run < runs; run++) {
      const t = table(4)
      const net = new TestNet(100 + run, 5, 400)
      const peers = setup(5, net, t)
      const rng = net.rng
      // Each starts with a different prefix of one game.
      const full = t.history()
      const events = grow(t, full, 30)
      for (const p of peers) for (const e of events.slice(0, rng.int(0, events.length))) p.h.add(e)
      for (let i = 1; i < peers.length; i++) net.link(peers[i]!.key, peers[rng.int(0, i - 1)]!.key)

      for (let round = 0; round < 6; round++) {
        net.run(rng.int(100, 3_000))
        // Somebody moves on the tip they know.
        const p = rng.pick(peers)
        const tip = p.h.tip()
        if (tip.state.result === undefined) {
          const e = moveOn(t, tip, playOrDraw(tip.state))
          p.set.publish(e)
        }
        if (rng.chance(0.5)) net.cut(peers.slice(0, rng.int(1, 4)).map((x) => x.key))
        else {
          const x = rng.pick(peers)
          const y = rng.pick(peers)
          if (x !== y && !net.connected(x.key, y.key)) net.link(x.key, y.key)
        }
      }
      // Heal: connect everyone in a line again, then let it settle.
      for (let i = 1; i < peers.length; i++) {
        if (!net.connected(peers[i]!.key, peers[i - 1]!.key)) net.link(peers[i]!.key, peers[i - 1]!.key)
      }
      net.run(120_000)

      const want = ids(peers[0]!.h)
      for (const p of peers) {
        expect(ids(p.h), `run ${run}`).toEqual(want)
        expect(p.h.tip().id, `run ${run}`).toBe(peers[0]!.h.tip().id)
      }
      expectNoRepeats(net, `run ${run}`)
    }
  })
})

describe('introductions', () => {
  it('AC-NET-43: a newcomer who links to one member ends up connected to everyone, the lower key of each pair making the request', () => {
    const net = new TestNet(3)
    const peers = setup(5, net)
    const [a, b, c, d, e] = peers as [Peer, Peer, Peer, Peer, Peer]
    net.link(a.key, b.key)
    net.link(c.key, a.key)
    net.link(d.key, b.key)
    net.run(30_000)
    for (const x of [a, b, c, d])
      for (const y of [a, b, c, d]) if (x !== y) expect(net.connected(x.key, y.key)).toBe(true)

    const before = net.manual
    net.link(e.key, c.key)
    net.run(30_000)
    expect(net.manual - before).toBe(1)
    for (const x of [a, b, c, d]) expect(net.connected(e.key, x.key)).toBe(true)
    expect(e.set.peers().sort()).toEqual([a, b, c, d].map((p) => p.key).sort())

    const requests = messages(net).filter((m) => m.msg.t === 'intro' && m.msg.step === 'request')
    expect(requests.length).toBeGreaterThan(0)
    for (const m of requests) if (m.msg.t === 'intro') expect(m.msg.from < m.msg.to).toBe(true)
  })

  it('a pair that cannot connect directly gives up after 20 s, keeps getting events through others, and does not retry', () => {
    const t = table(4)
    const [k0, , k2] = [0, 1, 2].map(keyOf) as [string, string, string]
    const net = new TestNet(4, 5, 50, 100, new Set([`${k0}|${k2}`]))
    const [a, b, c] = setup(3, net, t) as [Peer, Peer, Peer]
    net.link(a.key, b.key)
    net.link(b.key, c.key)
    net.run(60_000)
    expect(net.connected(a.key, c.key)).toBe(false)
    const e = moveOn(t, a.h.tip(), playOrDraw(a.h.tip().state))
    a.set.publish(e)
    expect(a.h.hasEvent(e.id)).toBe(true)
    net.run(5_000)
    expect(c.h.hasEvent(e.id)).toBe(true)
    const tries = messages(net).filter(
      (m) =>
        m.msg.t === 'intro' &&
        m.msg.step === 'request' &&
        [m.msg.from, m.msg.to].sort().join() === [k0, k2].sort().join(),
    )
    // Sent once by the lower key, forwarded once by B.
    expect(tries.length).toBe(2)

    // A later change makes everyone send hello again; the pair that gave up is not tried again.
    const [d] = setup(1, net, t, 3) as [Peer]
    net.link(d.key, b.key)
    net.run(60_000)
    const again = messages(net).filter(
      (m) =>
        m.msg.t === 'intro' &&
        m.msg.step === 'request' &&
        [m.msg.from, m.msg.to].sort().join() === [k0, k2].sort().join(),
    )
    expect(again.length).toBe(2)
  })
})

/** One end of a connection that the test plays by hand. */
function handPeer() {
  const sent: WireMessage[] = []
  let closed = 0
  const channel: Channel = {
    send: (raw) => sent.push(JSON.parse(raw) as WireMessage),
    close: () => {
      closed++
    },
  }
  return { channel, sent, closed: () => closed }
}

function lonePeer(key = keyOf(0)) {
  const net = new TestNet(5)
  const t = table(4)
  const h = t.history()
  const closes: { peer: string | null; reason: CloseReason; version?: number }[] = []
  const set = new PeerSet({
    secret: SECRET,
    key,
    store: historyStore(h),
    dialer: net.dialer(key),
    timer: net.clock,
    onClose: (peer, reason, version) => closes.push({ peer, reason, ...(version === undefined ? {} : { version }) }),
  })
  return { set, h, t, closes, net }
}

const helloFrom = (key: string, session: number, secret = SECRET, peers: string[] = []): string =>
  encodeWire({ t: 'hello', v: 1, key, proof: membershipProof(secret, session, key), tip: null, peers })

describe('the first message', () => {
  it('AC-NET-38: a hello with a wrong proof closes the connection, and nothing it sent reaches the history', () => {
    const { set, h, t, closes } = lonePeer()
    const x = handPeer()
    const link = set.connect(x.channel, 7)
    link.receive(helloFrom(keyOf(1), 7, new Uint8Array(16).fill(1)))
    const before = h.allEvents().length
    link.receive(encodeWire({ t: 'events', events: [moveOn(t, h.tip(), playOrDraw(h.tip().state))] }))
    expect(x.closed()).toBe(1)
    expect(closes).toEqual([{ peer: null, reason: 'bad-proof' }])
    expect(h.allEvents().length).toBe(before)
  })

  it('AC-NET-38: any other message before a valid hello closes the connection without reaching the history', () => {
    const { set, h, t, closes } = lonePeer()
    const x = handPeer()
    const link = set.connect(x.channel, 7)
    link.receive(encodeWire({ t: 'events', events: [moveOn(t, h.tip(), playOrDraw(h.tip().state))] }))
    expect(x.closed()).toBe(1)
    expect(closes[0]?.reason).toBe('no-hello')
    expect(h.allEvents().length).toBe(1)
  })

  it('AC-NET-48: a peer on another version is closed with a reason that says so', () => {
    const { set, closes } = lonePeer()
    const x = handPeer()
    const link = set.connect(x.channel, 7)
    link.receive(JSON.stringify({ t: 'hello', v: 2, key: keyOf(1), proof: 'f'.repeat(64), tip: null, peers: [] }))
    expect(x.closed()).toBe(1)
    expect(closes).toEqual([{ peer: null, reason: 'other-version', version: 2 }])
  })

  it('sends its own hello, with a valid proof, as soon as the channel opens', () => {
    const { set } = lonePeer()
    const x = handPeer()
    set.connect(x.channel, 42)
    expect(x.sent[0]).toEqual({
      t: 'hello',
      v: 1,
      key: keyOf(0),
      proof: membershipProof(SECRET, 42, keyOf(0)),
      tip: expect.stringMatching(/^[0-9a-f]{64}$/),
      peers: [],
    })
  })

  it('closes an introduced connection whose hello has another key, a connection to itself, and a second one to the same key', () => {
    const { set, closes } = lonePeer()
    const intro = handPeer()
    set.connect(intro.channel, 1, keyOf(2)).receive(helloFrom(keyOf(3), 1))
    const self = handPeer()
    set.connect(self.channel, 2).receive(helloFrom(keyOf(0), 2))
    const first = handPeer()
    set.connect(first.channel, 3).receive(helloFrom(keyOf(4), 3))
    const second = handPeer()
    set.connect(second.channel, 4).receive(helloFrom(keyOf(4), 4))
    expect(closes.map((c) => c.reason)).toEqual(['wrong-key', 'self', 'duplicate'])
    expect([intro.closed(), self.closed(), first.closed(), second.closed()]).toEqual([1, 1, 0, 1])
    expect(set.peers()).toEqual([keyOf(4)])
  })
})

describe('forwarding introductions', () => {
  it('AC-NET-44: forwards an intro only to a connected peer it is addressed to, and only from the peer it names', () => {
    const { set } = lonePeer()
    const x = handPeer()
    const y = handPeer()
    const lx = set.connect(x.channel, 1)
    lx.receive(helloFrom(keyOf(1), 1))
    set.connect(y.channel, 2).receive(helloFrom(keyOf(2), 2))
    const introsTo = (p: ReturnType<typeof handPeer>) => p.sent.filter((m) => m.t === 'intro')

    // Names someone else as the sender: dropped.
    lx.receive(encodeWire({ t: 'intro', to: keyOf(2), from: keyOf(9), step: 'request', code: 'abc' }))
    // Addressed to a key that isn't connected: dropped.
    lx.receive(encodeWire({ t: 'intro', to: keyOf(8), from: keyOf(1), step: 'request', code: 'abc' }))
    expect(introsTo(y)).toEqual([])
    expect(introsTo(x)).toEqual([])

    // A good one is passed on unchanged.
    const good: WireMessage = { t: 'intro', to: keyOf(2), from: keyOf(1), step: 'request', code: 'abc' }
    lx.receive(encodeWire(good))
    expect(introsTo(y)).toEqual([good])
  })

  it('does not send a peer an event that the peer listed in its have', () => {
    const { set, h, t } = lonePeer()
    const e = moveOn(t, h.tip(), playOrDraw(h.tip().state))
    const x = handPeer()
    const lx = set.connect(x.channel, 1)
    lx.receive(helloFrom(keyOf(1), 1))
    lx.receive(encodeWire({ t: 'have', ids: [t.genesis.id, e.id], more: false }))
    const y = handPeer()
    const ly = set.connect(y.channel, 2)
    ly.receive(helloFrom(keyOf(2), 2))
    ly.receive(encodeWire({ t: 'events', events: [e] }))
    expect(h.hasEvent(e.id)).toBe(true)
    expect(x.sent.filter((m) => m.t === 'events')).toEqual([])
  })

  it('re-sends its hello with the new list of peers when its connections change', () => {
    const { set } = lonePeer()
    const x = handPeer()
    set.connect(x.channel, 1).receive(helloFrom(keyOf(1), 1))
    const y = handPeer()
    const ly = set.connect(y.channel, 2)
    ly.receive(helloFrom(keyOf(2), 2))
    const hellos = x.sent.filter((m) => m.t === 'hello')
    expect(hellos.at(-1)).toMatchObject({ peers: [keyOf(1), keyOf(2)].sort() })
    ly.closed()
    expect(x.sent.filter((m) => m.t === 'hello').at(-1)).toMatchObject({ peers: [keyOf(1)] })
  })
})
