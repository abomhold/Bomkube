// Shared fixtures for the log's tests and the simulator. Not used by the app.

import { signGenesis, signMove, signVote } from './author'
import type { VoteKind } from './content'
import { type Crypto, fakeCrypto, type SignedEvent, type Signer } from './event'
import { History, type LogNode } from './history'
import { type ToyConfig, type ToyMove, type ToyState, toyRules } from './toy-rules'

export type ToyHistory = History<ToyConfig, ToyState, ToyMove>
export type ToyNode = LogNode<ToyState>

/** A deterministic, valid secp256k1 secret key for player `i`. */
export function secretFor(i: number): Uint8Array {
  const k = new Uint8Array(32)
  k[0] = 1
  k[31] = i + 1
  return k
}

export const SEED = 'a'.repeat(64)

export interface Table {
  crypto: Crypto
  signers: Signer[]
  genesis: SignedEvent
  history(): ToyHistory
}

/** A game of `n` seats, created by seat 0. Seat order follows player index. */
export function table(n: number, opts: { crypto?: Crypto; target?: number; seed?: string } = {}): Table {
  const crypto = opts.crypto ?? fakeCrypto
  const signers = Array.from({ length: n }, (_, i) => crypto.signer(secretFor(i)))
  const genesis = signGenesis(
    signers[0]!,
    { target: opts.target ?? 1_000_000 },
    signers.map((s) => s.pubkey),
    opts.seed ?? SEED,
    1,
  )
  return { crypto, signers, genesis, history: () => new History(toyRules, crypto, genesis) }
}

/** Signs a move by whoever is on turn at `parent` (or by `by`, to test rejections). */
export function moveOn(t: Table, parent: ToyNode, move: ToyMove = { type: 'play', n: 1 }, by?: number): SignedEvent {
  const seat = by ?? (toyRules.seatOnTurn(parent.state) as number)
  const e = signMove(toyRules, t.signers[seat]!, t.genesis.id, parent, move, 2)
  if ('error' in e) throw new Error(e.error)
  return e
}

export function voteOn(t: Table, prev: string, by: number, kind: VoteKind, seat: number, key?: string): SignedEvent {
  return signVote(t.signers[by]!, t.genesis.id, prev, kind, seat, 3, key)
}
