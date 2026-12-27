// The creator's Start: the genesis for the room's game (net.md, "Lobby and start").

import { type Config, defaultConfig } from '../../engine'
import { signGenesis } from '../log/author'
import type { SignedEvent, Signer } from '../log/event'
import type { History } from '../log/history'

export interface Member {
  key: string
  name: string
}

/** The lobby's choice: the default deck for the number of players, with these opening points. */
export function lobbyConfig(players: number, openingPoints: number): Config {
  return { ...defaultConfig(players), openingPoints }
}

/** Seats every member in join order. Throws if fewer than two joined or the signer isn't one of them. */
export function startGame(
  signer: Signer,
  members: readonly Member[],
  openingPoints: number,
  seed: string,
  createdAt: number,
  /** Fields that replace the lobby's choice, e.g. the browser tests' tiny deck. */
  override: Partial<Config> = {},
): SignedEvent {
  const seats = members.map((m) => m.key)
  if (seats.length < 2) throw new Error('a game needs at least two players')
  if (!seats.includes(signer.pubkey)) throw new Error('the creator must be in the game')
  return signGenesis(signer, { ...lobbyConfig(seats.length, openingPoints), ...override }, seats, seed, createdAt)
}

/**
 * Play again: the next game after `finished`, seating its seats that tapped, in the same order, with
 * the same rules (net.md, "Playing again" › "How it is built"). Throws if the signer hasn't tapped
 * or fewer than two have.
 */
export function startAgain<C, S, M>(
  signer: Signer,
  finished: History<C, S, M>,
  tapped: readonly string[],
  seed: string,
  createdAt: number,
): SignedEvent {
  const seats = finished.tip().keys.filter((k) => tapped.includes(k))
  if (!seats.includes(signer.pubkey)) throw new Error('only a seat that is in may start')
  if (seats.length < 2) throw new Error('a game needs at least two players')
  const content = JSON.parse(finished.root.event?.content ?? '{}') as { config?: unknown }
  return signGenesis(signer, content.config, seats, seed, createdAt, finished.game)
}
