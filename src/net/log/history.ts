// One peer's copy of a game: every event it holds, the tree of valid nodes
// they form, and the winning chain (net.md, "The log", "Votes", "Which
// history wins").
//
// Events can arrive in any order, more than once, and from anyone. An event
// whose `prev` isn't known yet waits; once its parent becomes valid it is
// checked. Two peers holding the same events build the same tree and pick
// the same chain, whatever order the events came in.

import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { type MoveContent, parseContent, type VoteContent, type VoteKind } from './content'
import { type Crypto, GAME_KIND, parseEvent, type SignedEvent } from './event'
import { type NodeKind, winningChain } from './fork-choice'
import { activeCount, type GameRules, type Seat } from './rules'

export interface LogNode<S> {
  readonly id: string
  readonly parent: string | null
  /** Genesis is 0. Every move and vote node adds 1. */
  readonly depth: number
  readonly kind: NodeKind
  readonly state: S
  /** Public key of each seat at this node. Changes only through a rekey vote. */
  readonly keys: readonly string[]
  /** move: the seat that signed it. vote: the seat voted on. */
  readonly seat: Seat | null
  readonly vote: { readonly kind: VoteKind; readonly key?: string } | null
  /** genesis and move nodes: the event. Vote nodes have none (their ID is derived). */
  readonly event: SignedEvent | null
}

export type AddResult = { status: 'added' | 'pending' | 'duplicate' } | { status: 'rejected'; reason: string }

interface Tally {
  readonly prev: string
  readonly kind: VoteKind
  readonly seat: Seat
  readonly key?: string | undefined
  /** Counted voters (seat → vote event ID). The target's own vote isn't counted. */
  readonly voters: Map<Seat, string>
}

type Parsed = { e: SignedEvent; c: MoveContent } | { e: SignedEvent; c: VoteContent }

/** Events a peer holds for one signer while their parent is unknown. Bounds memory and forwarding. */
export const MAX_WAITING_PER_SIGNER = 4096
const TRANSIENT = 'too many waiting events'

/** The deterministic ID of the node a passed vote creates: H(prev ‖ kind ‖ target). */
export function voteNodeId(prev: string, kind: VoteKind, seat: Seat, key?: string): string {
  const target = kind === 'rekey' ? `${seat}:${key}` : `${seat}`
  return bytesToHex(sha256(utf8ToBytes(`vote|${prev}|${kind}|${target}`)))
}

export class History<C, S, M> {
  readonly game: string
  readonly root: LogNode<S>
  private readonly events = new Map<string, SignedEvent>()
  private readonly rejected = new Set<string>()
  private readonly nodes = new Map<string, LogNode<S>>()
  private readonly kids = new Map<string, LogNode<S>[]>()
  private readonly reachOf = new Map<string, number>()
  private readonly waiting = new Map<string, Parsed[]>()
  private readonly tallies = new Map<string, Tally>()
  private readonly movesBy = new Map<string, string[]>()
  /** Every key that holds or has held a seat. Only these may have events waiting for a parent. */
  private readonly seated = new Set<string>()
  private readonly waitingBy = new Map<string, number>()
  private cachedChain: LogNode<S>[] | null = null

  constructor(
    private readonly rules: GameRules<C, S, M>,
    private readonly crypto: Crypto,
    genesis: unknown,
  ) {
    const e = parseEvent(genesis)
    if (!e || e.kind !== GAME_KIND || !crypto.verify(e)) throw new Error('invalid genesis event')
    const c = parseContent(e.content)
    if (c?.t !== 'genesis') throw new Error('not a genesis event')
    const config = rules.parseConfig(c.config, c.seats.length)
    if (config === null) throw new Error('invalid game config')
    this.game = e.id
    const started = rules.init(config, c.seats.length, c.seed)
    if (!started.ok) throw new Error(`the rules cannot start: ${started.error}`)
    const state = started.state
    for (const k of c.seats) this.seated.add(k)
    this.root = {
      id: e.id,
      parent: null,
      depth: 0,
      kind: 'genesis',
      state,
      keys: c.seats,
      seat: null,
      vote: null,
      event: e,
    }
    this.events.set(e.id, e)
    this.insert(this.root)
  }

  /** Adds an untrusted event from anywhere. Safe to call with duplicates and junk. */
  add(raw: unknown): AddResult {
    const e = parseEvent(raw)
    if (!e) return reject('malformed event')
    if (this.events.has(e.id)) return { status: 'duplicate' }
    if (this.rejected.has(e.id)) return reject('already rejected')
    // Only remember a rejection once the ID is known to be authentic. Otherwise
    // junk carrying a real event's ID could get the real event ignored.
    if (e.kind !== GAME_KIND) return reject('not a game event')
    if (!this.crypto.verify(e)) return reject('bad id or signature')
    const r = this.check(e)
    if (r.status === 'rejected' && r.reason !== TRANSIENT) this.rejected.add(e.id)
    return r
  }

  private check(e: SignedEvent): AddResult {
    const c = parseContent(e.content)
    if (!c) return reject('bad content')
    if (c.t === 'genesis') return reject('another genesis')
    if (c.game !== this.game) return reject('another game')
    const p: Parsed = c.t === 'move' ? { e, c } : { e, c }
    const parent = this.nodes.get(c.prev)
    if (!parent) {
      if (this.rejected.has(c.prev)) return reject('parent rejected')
      if (!this.seated.has(e.pubkey)) return reject('signer has no seat')
      const n = this.waitingBy.get(e.pubkey) ?? 0
      if (n >= MAX_WAITING_PER_SIGNER) return reject(TRANSIENT)
      this.waitingBy.set(e.pubkey, n + 1)
      this.events.set(e.id, e)
      const list = this.waiting.get(c.prev)
      if (list) list.push(p)
      else this.waiting.set(c.prev, [p])
      return { status: 'pending' }
    }
    const r = this.process(p, parent)
    if (r.status !== 'rejected') this.events.set(e.id, e)
    return r
  }

  /** Checks one event against its (valid) parent. May create nodes and unblock waiting events. */
  private process(p: Parsed, parent: LogNode<S>): AddResult {
    const result = p.c.t === 'move' ? this.processMove(p.e, p.c, parent) : this.processVote(p.e, p.c, parent)
    if (typeof result === 'object' && 'status' in result) return result
    this.drain(result)
    return { status: 'added' }
  }

  private processMove(e: SignedEvent, c: MoveContent, parent: LogNode<S>): AddResult | LogNode<S> {
    const turn = this.rules.seatOnTurn(parent.state)
    if (turn === null) return reject('game over')
    const seat = parent.keys.indexOf(e.pubkey)
    if (seat !== turn) return reject('not this key’s turn')
    if (c.turnNo !== parent.depth + 1) return reject('wrong turnNo')
    const move = this.rules.parseMove(c.move)
    if (move === null) return reject('invalid move')
    const r = this.rules.apply(parent.state, move)
    if (!r.ok) return reject(`illegal move: ${r.error}`)
    if (this.rules.stateHash(r.state) !== c.stateHash) return reject('stateHash mismatch')
    const node: LogNode<S> = {
      id: e.id,
      parent: parent.id,
      depth: parent.depth + 1,
      kind: 'move',
      state: r.state,
      keys: parent.keys,
      seat,
      vote: null,
      event: e,
    }
    const k = `${parent.id}:${seat}`
    this.movesBy.set(k, [...(this.movesBy.get(k) ?? []), e.id])
    return node
  }

  private processVote(e: SignedEvent, c: VoteContent, parent: LogNode<S>): AddResult | LogNode<S> {
    const { rules } = this
    const voter = parent.keys.indexOf(e.pubkey)
    if (voter < 0 || !rules.isActive(parent.state, voter)) return reject('voter has no active seat')
    if (c.seat >= parent.keys.length) return reject('no such seat')
    const turn = rules.seatOnTurn(parent.state)
    if (turn === null) return reject('game over')
    if (c.kind === 'skip' && c.seat !== turn) return reject('skip target is not on turn')
    if (c.kind !== 'skip' && !rules.isActive(parent.state, c.seat)) return reject('target seat not active')
    if (c.kind === 'rekey' && parent.keys.includes(c.key as string)) return reject('rekey to a key already seated')
    const id = voteNodeId(parent.id, c.kind, c.seat, c.key)
    let t = this.tallies.get(id)
    if (!t) {
      t = { prev: parent.id, kind: c.kind, seat: c.seat, key: c.key, voters: new Map() }
      this.tallies.set(id, t)
    }
    if (voter !== c.seat && !t.voters.has(voter)) t.voters.set(voter, e.id)
    if (this.nodes.has(id)) return { status: 'added' }
    if (t.voters.size * 2 <= activeCount(rules, parent.state, parent.keys.length)) return { status: 'added' }
    return this.voteNode(id, t, parent) ?? { status: 'added' }
  }

  private voteNode(id: string, t: Tally, parent: LogNode<S>): LogNode<S> | null {
    let state = parent.state
    let keys = parent.keys
    if (t.kind === 'rekey') {
      keys = parent.keys.map((k, s) => (s === t.seat ? (t.key as string) : k))
      this.seated.add(t.key as string)
    } else {
      const r = t.kind === 'skip' ? this.rules.skip(state) : this.rules.drop(state, t.seat)
      if (!r.ok) return null
      state = r.state
    }
    const vote = t.key === undefined ? { kind: t.kind } : { kind: t.kind, key: t.key }
    return {
      id,
      parent: parent.id,
      depth: parent.depth + 1,
      kind: 'vote',
      state,
      keys,
      seat: t.seat,
      vote,
      event: null,
    }
  }

  private drain(first: LogNode<S>): void {
    const queue = [first]
    while (queue.length > 0) {
      const node = queue.shift()!
      if (this.nodes.has(node.id)) continue
      this.insert(node)
      const list = this.waiting.get(node.id)
      if (!list) continue
      this.waiting.delete(node.id)
      for (const p of list) {
        this.release(p)
        const r = p.c.t === 'move' ? this.processMove(p.e, p.c, node) : this.processVote(p.e, p.c, node)
        if ('status' in r) {
          if (r.status === 'rejected') this.rejectWaiting(p.e.id)
        } else queue.push(r)
      }
    }
  }

  private release(p: Parsed): void {
    this.waitingBy.set(p.e.pubkey, (this.waitingBy.get(p.e.pubkey) ?? 1) - 1)
  }

  /** Rejects an event that was waiting, and everything waiting on it in turn. */
  private rejectWaiting(id: string): void {
    this.events.delete(id)
    this.rejected.add(id)
    const list = this.waiting.get(id)
    if (!list) return
    this.waiting.delete(id)
    for (const p of list) {
      this.release(p)
      this.rejectWaiting(p.e.id)
    }
  }

  private insert(node: LogNode<S>): void {
    this.nodes.set(node.id, node)
    this.reachOf.set(node.id, node.depth)
    this.cachedChain = null
    if (node.parent === null) return
    const siblings = this.kids.get(node.parent)
    if (siblings) siblings.push(node)
    else this.kids.set(node.parent, [node])
    let p: string | null = node.parent
    while (p !== null && (this.reachOf.get(p) ?? -1) < node.depth) {
      this.reachOf.set(p, node.depth)
      p = this.nodes.get(p)?.parent ?? null
    }
  }

  /** The winning chain, genesis first. */
  chain(): readonly LogNode<S>[] {
    if (!this.cachedChain) {
      this.cachedChain = winningChain({
        root: this.root,
        children: (id) => this.kids.get(id) ?? [],
        reach: (id) => this.reachOf.get(id) ?? -1,
      })
    }
    return this.cachedChain
  }

  tip(): LogNode<S> {
    const c = this.chain()
    return c[c.length - 1]!
  }

  node(id: string): LogNode<S> | undefined {
    return this.nodes.get(id)
  }

  children(id: string): readonly LogNode<S>[] {
    return this.kids.get(id) ?? []
  }

  hasEvent(id: string): boolean {
    return this.events.has(id)
  }

  /** Every event held (valid or waiting for its parent), genesis first. For syncing peers. */
  allEvents(): SignedEvent[] {
    return [...this.events.values()]
  }

  nodeCount(): number {
    return this.nodes.size
  }

  allNodes(): LogNode<S>[] {
    return [...this.nodes.values()]
  }

  /** Counted voters for a pending or passed vote. */
  voters(prev: string, kind: VoteKind, seat: Seat, key?: string): Seat[] {
    return [...(this.tallies.get(voteNodeId(prev, kind, seat, key))?.voters.keys() ?? [])]
  }

  /** Seats that signed two different valid moves for the same turn: signed proof of a take-back. */
  equivocations(): { prev: string; seat: Seat; moves: string[] }[] {
    const out: { prev: string; seat: Seat; moves: string[] }[] = []
    for (const [k, moves] of this.movesBy) {
      if (moves.length < 2) continue
      const [prev, seat] = k.split(':') as [string, string]
      out.push({ prev, seat: Number(seat), moves: [...moves] })
    }
    return out
  }
}

function reject(reason: string): AddResult {
  return { status: 'rejected', reason }
}
