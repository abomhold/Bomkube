// One simulated player: an honest client per net.md, with optional
// misbehaviour for testing. It holds its own History, forwards everything it
// learns, builds only on the winning chain it knows, and votes to skip a
// player whose turn timer has run out ("Timers and slow links").

import { signMove, signVote } from '../log/author'
import { engineRules, type PlayerMove } from '../log/engine-rules'
import type { Crypto, SignedEvent, Signer } from '../log/event'
import { History } from '../log/history'
import { type GameHistory, playOrDraw } from '../log/testkit'
import type { Clock, Rng } from './clock'
import type { Msg, Network } from './network'

export interface PeerConfig {
  /** Turn time, ms. */
  T: number
  /** Cap before an unacknowledged turn's clock starts anyway, ms. */
  G: number
  /** Think time on your own turn, ms, uniform in [thinkMin, thinkMax]. */
  thinkMin: number
  thinkMax: number
  /** Anti-entropy: send everything to one random reachable peer this often, ms. */
  syncEvery: number
}

export interface Behaviour {
  /** After the next player builds on one of my moves, publish a different move for that turn. */
  takeBack?: boolean
}

export interface Signed {
  event: SignedEvent
  time: number
  seat: number
  kind: 'move' | 'vote' | 'takeBack'
  prev: string
}

export class Peer {
  history: GameHistory
  /** Stop signing anything (used to let the network settle at the end of a run). */
  stopped = false
  /** Own events, written before publishing. Survives a wipe, as local storage would. */
  readonly outbox: SignedEvent[] = []
  private tipId = ''
  private seenAt = new Map<string, number>()
  private ackAt = new Map<string, number>()
  private moved = new Set<string>()
  private voted = new Set<string>()
  private tookBack = new Set<string>()

  constructor(
    readonly seat: number,
    private readonly signer: Signer,
    private readonly crypto: Crypto,
    private readonly genesis: SignedEvent,
    private readonly clock: Clock,
    private readonly rng: Rng,
    private readonly net: Network,
    private readonly cfg: PeerConfig,
    private readonly behaviour: Behaviour,
    private readonly record: (s: Signed) => void,
  ) {
    this.history = new History(engineRules, crypto, genesis)
    net.attach(seat, (from, msg) => this.receive(from, msg))
    this.scheduleSync()
    this.react()
  }

  /** Lose everything but the key and the outbox, as after clearing the page's memory. */
  wipe(keepOutbox: boolean): void {
    this.history = new History(engineRules, this.crypto, this.genesis)
    this.seenAt.clear()
    this.moved.clear()
    this.voted.clear()
    this.ackAt.clear()
    this.tipId = ''
    if (!keepOutbox) this.outbox.length = 0
    for (const e of this.outbox) {
      this.history.add(e)
      const c = JSON.parse(e.content) as { t: string; prev: string }
      if (c.t === 'move') this.moved.add(c.prev)
      else this.voted.add(c.prev)
    }
    this.react()
  }

  /** Sends everything held to every reachable peer. */
  syncAll(): void {
    const events = this.history.allEvents()
    for (let to = 0; to < this.net.size; to++) this.net.send(this.seat, to, { type: 'sync', events })
  }

  private receive(from: number, msg: Msg): void {
    if (msg.type === 'presence') {
      // Remember when each peer said it reached each tip. The timer only uses
      // the acknowledgement of whoever is on turn there (checked in checkTimer).
      const k = `${msg.tip}:${from}`
      if (!this.ackAt.has(k)) {
        this.ackAt.set(k, this.clock.now)
        this.clock.after(this.cfg.T, () => this.checkTimer(msg.tip))
      }
      return
    }
    const events = msg.type === 'event' ? [msg.event] : msg.events
    for (const e of events) {
      if (this.history.hasEvent(e.id)) continue
      const r = this.history.add(e)
      if (r.status === 'added' || r.status === 'pending')
        this.net.broadcast(this.seat, { type: 'event', event: e }, from)
    }
    this.react()
  }

  private publish(e: SignedEvent, kind: Signed['kind'], prev: string): void {
    this.outbox.push(e)
    this.history.add(e)
    this.record({ event: e, time: this.clock.now, seat: this.seat, kind, prev })
    this.net.broadcast(this.seat, { type: 'event', event: e })
    this.react()
  }

  private react(): void {
    const tip = this.history.tip()
    if (this.behaviour.takeBack) this.maybeTakeBack()
    if (tip.id === this.tipId) return
    this.tipId = tip.id
    if (!this.seenAt.has(tip.id)) this.seenAt.set(tip.id, this.clock.now)
    this.net.broadcast(this.seat, { type: 'presence', tip: tip.id })
    const turn = engineRules.seatOnTurn(tip.state)
    if (turn === null || this.stopped) return
    if (turn === this.seat) {
      if (!this.moved.has(tip.id)) {
        this.clock.after(this.rng.int(this.cfg.thinkMin, this.cfg.thinkMax), () => this.move(tip.id))
      }
    } else {
      this.clock.after(this.cfg.G + this.cfg.T, () => this.checkTimer(tip.id))
    }
  }

  private move(parentId: string): void {
    const tip = this.history.tip()
    if (this.stopped || tip.id !== parentId || this.moved.has(parentId)) return
    // A bot that sometimes draws when it could play, for variety and longer games.
    const move: PlayerMove = this.rng.chance(0.3) ? { type: 'draw' } : playOrDraw(tip.state)
    const e = signMove(engineRules, this.signer, this.history.game, tip, move, this.clock.now)
    if ('error' in e) return
    this.moved.add(parentId)
    this.publish(e, 'move', parentId)
  }

  private checkTimer(tipId: string): void {
    const tip = this.history.tip()
    if (this.stopped || tip.id !== tipId || this.voted.has(tipId)) return
    const turn = engineRules.seatOnTurn(tip.state)
    if (turn === null || turn === this.seat) return
    const start = Math.min(
      this.ackAt.get(`${tipId}:${turn}`) ?? Number.POSITIVE_INFINITY,
      this.seenAt.get(tipId)! + this.cfg.G,
    )
    if (this.clock.now < start + this.cfg.T) return
    this.voted.add(tipId)
    this.publish(signVote(this.signer, this.history.game, tipId, 'skip', turn, this.clock.now), 'vote', tipId)
  }

  /** Misbehaviour: once a later move builds on my move, sign a different move for the same turn. */
  private maybeTakeBack(): void {
    if (this.stopped) return
    for (const mine of this.outbox) {
      const node = this.history.node(mine.id)
      if (node?.kind !== 'move' || this.tookBack.has(mine.id)) continue
      const builtOn = this.history.children(mine.id).some((n) => n.kind === 'move')
      if (!builtOn) continue
      this.tookBack.add(mine.id)
      const parent = this.history.node(node.parent!)!
      const prior = JSON.parse(mine.content).move as PlayerMove
      // With nothing to play, the other move is the same draw signed again: a new event all the same.
      const other: PlayerMove = prior.type === 'draw' ? playOrDraw(parent.state) : { type: 'draw' }
      const e = signMove(engineRules, this.signer, this.history.game, parent, other, this.clock.now)
      if (!('error' in e)) this.publish(e, 'takeBack', parent.id)
      return
    }
  }

  private scheduleSync(): void {
    this.clock.after(this.cfg.syncEvery, () => {
      const others = Array.from({ length: this.net.size }, (_, i) => i).filter((i) => this.net.canReach(this.seat, i))
      if (others.length > 0 && this.net.isOnline(this.seat)) {
        this.net.send(this.seat, this.rng.pick(others), { type: 'sync', events: this.history.allEvents() })
      }
      if (!this.stopped) this.scheduleSync()
    })
  }
}
