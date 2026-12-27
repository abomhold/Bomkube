// The creator's Start: the genesis for the room's game (net.md, "Lobby and start").

import { type Config, defaultConfig } from '../../engine'
import { signGenesis } from '../log/author'
import type { SignedEvent, Signer } from '../log/event'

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
): SignedEvent {
  const seats = members.map((m) => m.key)
  if (seats.length < 2) throw new Error('a game needs at least two players')
  if (!seats.includes(signer.pubkey)) throw new Error('the creator must be in the game')
  return signGenesis(signer, lobbyConfig(seats.length, openingPoints), seats, seed, createdAt)
}
