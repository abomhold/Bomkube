// Runs one simulated game: N peers, a network schedule (delays, loss,
// partitions, outages), then a settling phase where everyone stops signing,
// reconnects and syncs, so the end state can be checked.

import { type Config, defaultConfig, type GameState } from '../../engine'
import { engineRules } from '../log/engine-rules'
import { type Crypto, fakeCrypto, nostrCrypto, type SignedEvent } from '../log/event'
import { History, type LogNode } from '../log/history'
import { type GameHistory, table } from '../log/testkit'
import { Clock, Rng } from './clock'
import { type LinkConfig, Network } from './network'
import { Peer, type PeerConfig, type Signed } from './peer'

export type { PeerConfig }

export interface Scenario {
  seed: number
  players: number
  link: LinkConfig
  peer: PeerConfig
  /** The engine config; default is `defaultConfig(players)`. */
  config?: Config
  /** Play time, ms. Then everyone stops and the network settles. */
  duration: number
  /** Non-overlapping splits. `groups[i]` is peer i's side. */
  partitions: { from: number; to: number; groups: number[] }[]
  /** A peer offline from `from` to `to`; optionally loses its memory while away. */
  outages: { peer: number; from: number; to: number; wipe?: 'keepOutbox' | 'loseOutbox' | undefined }[]
  /** Seats that take back a move after the next player built on it. */
  takeBack: number[]
  /** Real Schnorr signatures (slow); default is the fake. */
  realCrypto?: boolean
}

export interface SimResult {
  peers: Peer[]
  signed: Signed[]
  /** Each peer's winning chain (node IDs) at labelled moments, e.g. `heal:0`. */
  snapshots: Map<string, string[][]>
  /** A fresh History fed, in a shuffled order, every event any peer holds at the end. */
  union: GameHistory
  finalChain: readonly LogNode<GameState>[]
  converged: boolean
}

/** The game's shuffle seed, so every schedule also plays a different deal. */
const gameSeed = (n: number): string => n.toString(16).padStart(64, '0')

export function runSim(s: Scenario): SimResult {
  const crypto: Crypto = s.realCrypto ? nostrCrypto : fakeCrypto
  const t = table(s.players, { crypto, config: s.config ?? defaultConfig(s.players), seed: gameSeed(s.seed) })
  const clock = new Clock()
  const rng = new Rng(s.seed)
  const net = new Network(clock, rng, s.link)
  const signed: Signed[] = []
  const snapshots = new Map<string, string[][]>()

  const peers = t.signers.map(
    (signer, seat) =>
      new Peer(seat, signer, crypto, t.genesis, clock, rng, net, s.peer, { takeBack: s.takeBack.includes(seat) }, (x) =>
        signed.push(x),
      ),
  )
  const snap = (label: string) =>
    snapshots.set(
      label,
      peers.map((p) => p.history.chain().map((n) => n.id)),
    )
  net.onLinkChange(() => {
    for (const p of peers) p.syncAll()
  })

  s.partitions.forEach((p, i) => {
    clock.at(p.from, () => {
      snap(`split:${i}`)
      net.setGroups(p.groups)
    })
    clock.at(p.to, () => {
      snap(`heal:${i}`)
      net.setGroups(null)
    })
  })
  for (const o of s.outages) {
    clock.at(o.from, () => net.setOnline(o.peer, false))
    clock.at(o.to, () => {
      if (o.wipe) peers[o.peer]!.wipe(o.wipe === 'keepOutbox')
      net.setOnline(o.peer, true)
    })
  }

  clock.runUntil(s.duration)
  snap('end')

  // Settle: nobody signs anything new; everyone reconnects over lossless links and syncs.
  for (const p of peers) p.stopped = true
  net.link = { ...s.link, loss: 0, duplicate: 0 }
  net.setGroups(null)
  for (let i = 0; i < s.players; i++) net.setOnline(i, true)
  for (let round = 0; round < 2; round++) {
    for (const p of peers) p.syncAll()
    clock.runUntil(clock.now + 10 * s.link.maxDelay + s.peer.syncEvery + 1)
  }
  clock.runUntil(Number.MAX_SAFE_INTEGER)

  // Everything any peer still holds. (A move signed offline by a peer that then
  // lost its memory is gone for good, as it would be in real life.)
  const held = new Map<string, SignedEvent>()
  for (const p of peers) for (const e of p.history.allEvents()) held.set(e.id, e)
  held.delete(t.genesis.id)
  const order = [t.genesis, ...held.values()]
  for (let i = order.length - 1; i > 1; i--) {
    const j = rng.int(1, i)
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }
  const union = new History(engineRules, crypto, t.genesis)
  for (const e of order) union.add(e)

  const tip = union.tip().id
  const converged = peers.every((p) => p.history.tip().id === tip)
  return { peers, signed, snapshots, union, finalChain: union.chain(), converged }
}
