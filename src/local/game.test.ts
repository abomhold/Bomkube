import { describe, expect, it } from 'vitest'
import { botMove, poolSize, seatOnTurn } from '../engine'
import { type LocalGame, newGame, people, playMove, rematch, snapshot } from './game'
import { defaultSetup, type LocalSetup } from './setup'
import { seed } from './testing'

const start = (setup: LocalSetup = defaultSetup('Alex'), n = 1): LocalGame => {
  const r = newGame(setup, seed(n))
  if (!r.ok) throw new Error(r.reason)
  return r.game
}
const extra = { turnStartedAt: 5, chat: [] }
const must = (game: LocalGame, move: Parameters<typeof playMove>[1]): LocalGame => {
  const r = playMove(game, move)
  if (!r.ok) throw new Error(r.reason)
  return r.game
}
/** Plays bot moves for every seat until `stop` says so or the game ends. */
function run(game: LocalGame, stop: (g: LocalGame) => boolean = () => false): LocalGame {
  let g = game
  for (let i = 0; i < 5000 && !g.state.result && !stop(g); i++) {
    const r = playMove(g, botMove(g.state))
    g = r.ok ? r.game : must(g, { type: 'draw' })
  }
  return g
}

describe('newGame', () => {
  it('AC-DEMO-2: the same setup and seed give the same first snapshot', () => {
    expect(snapshot(start(), 0, extra)).toEqual(snapshot(start(), 0, extra))
    expect(snapshot(start(undefined, 2), 0, extra).rack).not.toEqual(snapshot(start(), 0, extra).rack)
  })
})

describe('rematch', () => {
  it('AC-DEMO-11: keeps the seats and rules and takes a new seed', () => {
    const setup: LocalSetup = { ...defaultSetup('Alex', 4), openingPoints: 50 }
    const game = run(start(setup), (g) => g.moves.length >= 6)
    const again = rematch(game, seed(9))
    expect(again.ok).toBe(true)
    if (!again.ok) return
    expect(again.game.setup).toEqual(setup)
    expect(again.game.seed).toEqual(seed(9))
    expect(again.game.moves).toEqual([])
    expect(again.game.state.config.openingPoints).toBe(50)
    expect(again.game.state.racks).not.toEqual(start(setup).state.racks)
  })
})

describe('snapshot', () => {
  it('AC-DEMO-5: shows the viewer their rack and the public state', () => {
    const game = run(start(), (g) => g.moves.length >= 9)
    const { state } = game
    for (const viewer of [0, 2]) {
      const snap = snapshot(game, viewer, extra)
      expect(snap.you).toBe(viewer)
      expect(snap.rack).toEqual(state.racks[viewer])
      expect(snap.players.map((p) => p.tileCount)).toEqual(state.racks.map((r) => r.length))
      expect(snap.players.map((p) => p.name)).toEqual(['Alex', 'Maya', 'Jordan', 'Sam'])
      expect(snap.poolCount).toBe(poolSize(state))
      expect(snap.turn).toEqual({ seat: seatOnTurn(state), deadline: null, startedAt: 5, seen: true })
      expect(snap.table).toEqual(state.table)
      expect(snap.order).toEqual(state.order)
      expect(snap.deck).toEqual({ colours: 4, maxValue: 13, copies: 2, jokers: 2 })
      expect(snap.result).toBeNull()
    }
  })

  it('AC-DEMO-5: a new game deals 14 tiles each and has no peers', () => {
    const snap = snapshot(start(), 0, extra)
    expect(snap.rack).toHaveLength(14)
    expect(snap.poolCount).toBe(106 - 4 * 14)
    expect(snap.sync).toEqual({ state: 'synced', peers: [] })
  })
})

describe('playMove', () => {
  it('AC-DEMO-6: a refused play changes nothing', () => {
    const game = start()
    const r = playMove(game, { type: 'play', table: [[0, 1]] })
    expect(r.ok).toBe(false)
    expect(game.moves).toEqual([])
    expect(game.history).toEqual([])
  })

  it('AC-DEMO-8: history lists each move in order, settled', () => {
    const game = run(start(), (g) => g.history.some((e) => e.action.kind === 'played'))
    expect(game.history.map((e) => e.turnNo)).toEqual(game.history.map((_, i) => i + 1))
    expect(game.history.every((e) => e.settled && !e.conflict)).toBe(true)
    const kinds = new Set(game.history.map((e) => e.action.kind))
    expect(kinds).toContain('drew')
    expect(kinds).toContain('opened')
    expect(kinds).toContain('played')
    // A seat's first play is its opening; the tiles and points match what happened to the table.
    const seen = new Set<number>()
    let table: number[][] = []
    for (const e of game.history) {
      if (e.action.kind === 'opened' || e.action.kind === 'played') {
        expect(e.action.kind).toBe(seen.has(e.seat) ? 'played' : 'opened')
        seen.add(e.seat)
        expect(e.action.tiles).toBe(e.table.flat().length - table.flat().length)
        expect(e.action.points).toBeGreaterThan(0)
        if (e.action.kind === 'opened') expect(e.action.points).toBeGreaterThanOrEqual(30)
      }
      table = e.table
    }
  })

  it('AC-DEMO-8: a draw from an empty pool is a pass', () => {
    const done = run(start(defaultSetup('Alex', 1)))
    expect(done.state.result).toBeDefined()
    const passed = done.history.filter((e) => e.action.kind === 'passed')
    if (done.state.result!.reason === 'stalemate') expect(passed.length).toBeGreaterThan(0)
  })

  it('AC-DEMO-12: with the opening rule off everyone counts as opened and a first play is "played"', () => {
    const game = start({ ...defaultSetup('Alex'), openingPoints: 0 })
    expect(snapshot(game, 0, extra).players.every((p) => p.opened)).toBe(true)
    const later = run(game, (g) => g.history.some((e) => e.action.kind !== 'drew'))
    expect(later.history.some((e) => e.action.kind === 'opened')).toBe(false)
    expect(later.history.at(-1)!.action.kind).toBe('played')
  })
})

describe('people', () => {
  it('lists the seats played by people', () => {
    const setup: LocalSetup = {
      seats: [
        { name: 'A', bot: false },
        { name: 'B', bot: true },
        { name: 'C', bot: false },
      ],
      openingPoints: 30,
    }
    expect(people(start(setup))).toEqual([0, 2])
  })
})
