// A local game: the engine state plus what the screen needs that the engine doesn't keep (names, the
// list of moves, history). Pure and immutable. See docs/demo.md.

import {
  apply,
  type Config,
  canonicalSet,
  type GameState,
  init,
  type Move,
  playerView,
  poolSize,
  seatOnTurn,
  type TileId,
} from '../engine'
import type { ChatMessage, GameSnapshot, HistoryAction, HistoryEntry, Seat } from '../ui/contract'
import { type LocalSetup, setupConfig } from './setup'

export interface LocalGame {
  setup: LocalSetup
  seed: Uint8Array
  state: GameState
  /** Every move applied so far, in order: with the setup and seed, enough to rebuild the game. */
  moves: Move[]
  history: HistoryEntry[]
}

export type GameOutcome = { ok: true; game: LocalGame } | { ok: false; reason: string }

export function newGame(setup: LocalSetup, seed: Uint8Array): GameOutcome {
  const started = init(setupConfig(setup), setup.seats.length, seed)
  if (!started.ok) return { ok: false, reason: started.error.message }
  return { ok: true, game: { setup, seed, state: started.value, moves: [], history: [] } }
}

/** The same seats and rules, dealt again from a new seed. */
export const rematch = (game: LocalGame, seed: Uint8Array): GameOutcome => newGame(game.setup, seed)

const tableTotal = (c: Config, table: readonly TileId[][]): number =>
  table.reduce((sum, set) => sum + (canonicalSet(c, set)?.points ?? 0), 0)

/** What a move did, for the history list. Shared with the network game (src/app/online/source.ts). */
export function describeMove(before: GameState, after: GameState, move: Move, seat: Seat): HistoryAction {
  switch (move.type) {
    case 'play': {
      const tiles = before.racks[seat]!.length - after.racks[seat]!.length
      const points = tableTotal(after.config, after.table) - tableTotal(before.config, before.table)
      const opening = !before.opened[seat] && before.config.openingPoints > 0
      return { kind: opening ? 'opened' : 'played', tiles, points }
    }
    case 'draw':
      return poolSize(before) === 0 ? { kind: 'passed' } : { kind: 'drew' }
    case 'skip':
      return { kind: 'skipped' }
    case 'drop':
      return { kind: 'dropped' }
  }
}

/** Applies a move by the seat on turn. A refused move leaves the game as it was. */
export function playMove(game: LocalGame, move: Move): GameOutcome {
  const before = game.state
  const applied = apply(before, move)
  if (!applied.ok) return { ok: false, reason: applied.error.message }
  const after = applied.value
  const seat = move.type === 'drop' ? move.seat : seatOnTurn(before)
  const entry: HistoryEntry = {
    turnNo: after.turnNo,
    seat,
    action: describeMove(before, after, move, seat),
    settled: true, // nothing can undo a local move
    conflict: false,
    table: after.table,
  }
  return { ok: true, game: { ...game, state: after, moves: [...game.moves, move], history: [...game.history, entry] } }
}

export const seedHex = (seed: Uint8Array): string => Array.from(seed, (b) => b.toString(16).padStart(2, '0')).join('')

export const isBot = (game: LocalGame, seat: Seat): boolean => game.setup.seats[seat]?.bot ?? false

/** Seats played by people, in seat order. */
export const people = (game: LocalGame): Seat[] => game.setup.seats.flatMap((s, seat) => (s.bot ? [] : [seat]))

/** What the screen shows to `viewer`. `turnStartedAt` and `chat` come from the caller: the engine has no clock. */
export function snapshot(
  game: LocalGame,
  viewer: Seat,
  extra: { turnStartedAt: number; chat: ChatMessage[] },
): GameSnapshot {
  const { state, setup } = game
  const c = state.config
  const view = playerView(state, viewer)
  const noOpening = c.openingPoints === 0
  return {
    deck: { colours: c.colours, maxValue: c.maxValue, copies: c.copies, jokers: c.jokers },
    roomSecret: `local-${seedHex(game.seed)}`,
    you: viewer,
    order: state.order,
    players: setup.seats.map((s, seat) => ({
      seat,
      name: s.name,
      tileCount: state.racks[seat]!.length,
      opened: noOpening || state.opened[seat]!,
      presence: { kind: 'online' },
      active: state.active[seat]!,
    })),
    turn: { seat: seatOnTurn(state), deadline: null, startedAt: extra.turnStartedAt, seen: true },
    pace: 'live',
    table: state.table,
    rack: view.rack,
    poolCount: poolSize(state),
    openingPoints: c.openingPoints,
    sync: { state: 'synced', peers: [] },
    sending: false,
    notices: [],
    history: game.history,
    chat: extra.chat,
    result: state.result ?? null,
  }
}
