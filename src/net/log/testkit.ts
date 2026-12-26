// Shared fixtures for the log's tests and the simulator. Not used by the app.

import { botMove, type Config, defaultConfig, type GameState } from '../../engine'
import { signGenesis, signMove, signVote } from './author'
import type { VoteKind } from './content'
import { engineRules, type PlayerMove } from './engine-rules'
import { type Crypto, fakeCrypto, type SignedEvent, type Signer } from './event'
import { History, type LogNode } from './history'

export type GameHistory = History<Config, GameState, PlayerMove>
export type GameNode = LogNode<GameState>

/** A deterministic, valid secp256k1 secret key for player `i`. */
export function secretFor(i: number): Uint8Array {
  const k = new Uint8Array(32)
  k[0] = 1
  k[31] = i + 1
  return k
}

export const SEED = 'a'.repeat(64)

/**
 * A deck of 1s, 2s and 3s with no opening rule, so nearly every rack can play from the first turn.
 * Tests about forks need a seat with two different legal moves: a play and a draw.
 */
export const easyConfig = (seats: number): Config => ({
  ...defaultConfig(seats),
  maxValue: 3,
  copies: 16,
  jokers: 0,
  openingPoints: 0,
})

export interface Table {
  crypto: Crypto
  signers: Signer[]
  genesis: SignedEvent
  history(): GameHistory
}

/** A game of `n` seats, created by seat 0. Seat numbers follow player index; the engine shuffles the turn order. */
export function table(n: number, opts: { crypto?: Crypto; config?: Config; seed?: string } = {}): Table {
  const crypto = opts.crypto ?? fakeCrypto
  const signers = Array.from({ length: n }, (_, i) => crypto.signer(secretFor(i)))
  const genesis = signGenesis(
    signers[0]!,
    opts.config ?? easyConfig(n),
    signers.map((s) => s.pubkey),
    opts.seed ?? SEED,
    1,
  )
  return { crypto, signers, genesis, history: () => new History(engineRules, crypto, genesis) }
}

/** The bot's move for the seat on turn: a play if it finds one, otherwise a draw. */
export const playOrDraw = (state: GameState): PlayerMove => botMove(state) as PlayerMove

/** A play for the seat on turn. Throws if the bot finds none, so a fixture can't quietly test the wrong thing. */
export function somePlay(state: GameState): PlayerMove {
  const move = playOrDraw(state)
  if (move.type !== 'play') throw new Error('no play here; pick another seed')
  return move
}

/** Signs a move by whoever is on turn at `parent` (or by `by`, to test rejections). A play unless told otherwise. */
export function moveOn(
  t: Table,
  parent: GameNode,
  move: PlayerMove = somePlay(parent.state),
  by?: number,
): SignedEvent {
  const seat = by ?? (engineRules.seatOnTurn(parent.state) as number)
  const e = signMove(engineRules, t.signers[seat]!, t.genesis.id, parent, move, 2)
  if ('error' in e) throw new Error(e.error)
  return e
}

export function voteOn(t: Table, prev: string, by: number, kind: VoteKind, seat: number, key?: string): SignedEvent {
  return signVote(t.signers[by]!, t.genesis.id, prev, kind, seat, 3, key)
}
