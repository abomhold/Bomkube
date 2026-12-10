// A GameSource for a local game: applies the people's moves through the engine, lets bot seats move
// after a delay, and decides whose rack is on screen when several people share the device.
// The clock is injected, so tests drive it. See docs/demo.md ("Playing", "Pass and play").

import { botMove, type Move, seatOnTurn } from '../engine'
import type { ChatMessage, GameSnapshot, GameSource, Seat } from '../ui/contract'
import { isBot, type LocalGame, people, playMove, snapshot } from './game'

export interface LocalClock {
  now: () => number
  later: (fn: () => void, ms: number) => void
}

export interface LocalSourceOptions {
  clock: LocalClock
  /** Called with the game after every move, e.g. to save it. */
  onMove?: (game: LocalGame) => void
  /** How long a bot "thinks", in ms. */
  botDelay?: number
}

export interface LocalSource extends GameSource {
  game(): LocalGame
  /** The person the device should be passed to before play goes on, or null. */
  handover(): Seat | null
  /** The person at the device accepts the hand-over: their rack is shown from now on. */
  reveal(): void
  /** Bots only move between start() and stop(). */
  start(): void
  stop(): void
}

export const BOT_DELAY = 900

/** The first person on turn from the current seat onwards, in turn order. */
function nextPerson(game: LocalGame): Seat {
  const { order, turn, active } = game.state
  for (let i = 0; i < order.length; i++) {
    const seat = order[(turn + i) % order.length]!
    if (active[seat] && !isBot(game, seat)) return seat
  }
  return people(game)[0]!
}

export function createLocalSource(initial: LocalGame, opts: LocalSourceOptions): LocalSource {
  const { clock, onMove, botDelay = BOT_DELAY } = opts
  let game = initial
  const shared = people(game).length > 1
  let viewer: Seat = nextPerson(game)
  let handover: Seat | null = shared && !game.state.result ? viewer : null
  let chat: ChatMessage[] = []
  let turnStartedAt = clock.now()
  let running = false
  let generation = 0
  let snap: GameSnapshot = snapshot(game, viewer, { turnStartedAt, chat })
  const listeners = new Set<() => void>()

  const changed = () => {
    snap = snapshot(game, viewer, { turnStartedAt, chat })
    for (const l of [...listeners]) l()
  }

  const scheduleBot = () => {
    if (!running || game.state.result || !isBot(game, seatOnTurn(game.state))) return
    const mine = generation
    clock.later(() => {
      if (!running || mine !== generation) return
      const seat = seatOnTurn(game.state)
      if (game.state.result || !isBot(game, seat)) return
      // A bot's play that the engine refuses becomes a draw, so the game can't get stuck.
      if (!commit(botMove(game.state))) commit({ type: 'draw' })
    }, botDelay)
  }

  function commit(move: Move): boolean {
    const next = playMove(game, move)
    if (!next.ok) return false
    game = next.game
    turnStartedAt = clock.now()
    const seat = seatOnTurn(game.state)
    if (game.state.result) handover = null
    else if (shared && !isBot(game, seat) && seat !== viewer) handover = seat
    onMove?.(game)
    changed()
    scheduleBot()
    return true
  }

  const myTurn = () => handover === null && !game.state.result && seatOnTurn(game.state) === viewer

  return {
    getSnapshot: () => snap,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    play(table) {
      if (myTurn()) commit({ type: 'play', table })
    },
    draw() {
      if (myTurn()) commit({ type: 'draw' })
    },
    vote() {},
    dismiss() {},
    chat(text) {
      const trimmed = text.trim()
      if (!trimmed) return
      chat = [...chat, { id: `c${chat.length}`, seat: viewer, text: trimmed, at: clock.now() }]
      changed()
    },

    game: () => game,
    handover: () => handover,
    reveal() {
      if (handover === null) return
      viewer = handover
      handover = null
      changed()
    },
    start() {
      running = true
      generation++
      scheduleBot()
    },
    stop() {
      running = false
    },
  }
}
