// Building the events this peer signs. The checks a receiver makes live in
// history.ts; these helpers only produce events that pass them.

import type { VoteKind } from './content'
import { PROTOCOL_VERSION } from './content'
import { type EventTemplate, GAME_KIND, type SignedEvent, type Signer } from './event'
import type { LogNode } from './history'
import type { GameRules, Seat } from './rules'

export function signGenesis(
  signer: Signer,
  config: unknown,
  seats: readonly string[],
  seed: string,
  createdAt: number,
  /** Play again: the finished game this one follows. */
  after?: string,
): SignedEvent {
  const content = { t: 'genesis', v: PROTOCOL_VERSION, config, seats: [...seats], seed }
  return signer.sign(template(after === undefined ? content : { ...content, after }, createdAt))
}

/** Signs `move` on top of `parent`, or returns the engine's error. */
export function signMove<C, S, M>(
  rules: GameRules<C, S, M>,
  signer: Signer,
  game: string,
  parent: LogNode<S>,
  move: M,
  createdAt: number,
): SignedEvent | { error: string } {
  const r = rules.apply(parent.state, move)
  if (!r.ok) return { error: r.error }
  const content = {
    t: 'move',
    game,
    turnNo: parent.depth + 1,
    prev: parent.id,
    move,
    stateHash: rules.stateHash(r.state),
  }
  return signer.sign(template(content, createdAt))
}

export function signVote(
  signer: Signer,
  game: string,
  prev: string,
  kind: VoteKind,
  seat: Seat,
  createdAt: number,
  key?: string,
): SignedEvent {
  const content = key === undefined ? { t: 'vote', game, kind, prev, seat } : { t: 'vote', game, kind, prev, seat, key }
  return signer.sign(template(content, createdAt))
}

function template(content: unknown, createdAt: number): EventTemplate {
  return { kind: GAME_KIND, created_at: createdAt, tags: [], content: JSON.stringify(content) }
}
