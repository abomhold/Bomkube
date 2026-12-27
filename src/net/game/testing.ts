// Fixtures for the room log's tests: a tiny deck so a game ends in a few turns, and a way to play
// one out. Not used by the app.

import { botMove, type Config, type GameState } from '../../engine'
import { signGenesis, signMove } from '../log/author'
import { engineRules, type PlayerMove } from '../log/engine-rules'
import { fakeCrypto, type SignedEvent, type Signer } from '../log/event'
import { secretFor } from '../log/testkit'
import { signJoin } from './join'
import { RoomLog } from './room-log'

export type GameLog = RoomLog<Config, GameState, PlayerMove>

/** One colour of 1 to 3, two copies, one tile each: a game ends in stalemate after a few draws. */
export const tinyConfig: Config = {
  colours: 1,
  maxValue: 3,
  copies: 2,
  jokers: 0,
  handSize: 1,
  openingPoints: 0,
  strictJoker: false,
  timeoutDraw: 1,
}

export const people = ['Maya', 'Sam', 'Ana', 'Leo'].map((name, i) => ({
  name,
  signer: fakeCrypto.signer(secretFor(i)),
}))
export const [maya, sam, ana] = people.map((p) => p.signer) as [Signer, Signer, Signer]

export const roomLog = (): GameLog => new RoomLog(engineRules, fakeCrypto, maya.pubkey)

/** A room where the first `n` people joined, and Maya started a tiny game seating them. */
export function tinyRoom(n: number): { log: GameLog; genesis: SignedEvent } {
  const log = roomLog()
  for (const [i, p] of people.slice(0, n).entries()) log.add(signJoin(p.signer, p.name, 10 + i))
  const genesis = signGenesis(
    maya,
    tinyConfig,
    people.slice(0, n).map((p) => p.signer.pubkey),
    'e'.repeat(64),
    100,
  )
  log.add(genesis)
  return { log, genesis }
}

/** The next move for whoever is on turn in the room's game: the bot's play, else a draw. */
export function nextMove(log: GameLog, createdAt = 200): SignedEvent | null {
  const g = log.game()
  if (!g) return null
  const tip = g.tip()
  const seat = engineRules.seatOnTurn(tip.state)
  if (seat === null) return null
  const signer = people.find((p) => p.signer.pubkey === tip.keys[seat])?.signer
  if (!signer) throw new Error('no signer for the seat on turn')
  let e = signMove(engineRules, signer, g.game, tip, botMove(tip.state) as PlayerMove, createdAt)
  if ('error' in e) e = signMove(engineRules, signer, g.game, tip, { type: 'draw' }, createdAt)
  if ('error' in e) throw new Error(e.error)
  return e
}

/** Plays the room's game to the end in this log. Returns the moves. */
export function playOut(log: GameLog): SignedEvent[] {
  const out: SignedEvent[] = []
  for (let i = 0; i < 200; i++) {
    const e = nextMove(log, 200 + i)
    if (!e) return out
    log.add(e)
    out.push(e)
  }
  throw new Error('the game did not end')
}
