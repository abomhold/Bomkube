import { describe, expect, it } from 'vitest'
import { botMove } from '../engine'
import { type LocalGame, newGame, playMove, snapshot } from './game'
import { decodeSave, encodeSave } from './save'
import { defaultSetup } from './setup'
import { seed } from './testing'

function played(moves: number): LocalGame {
  const r = newGame(defaultSetup('Alex'), seed(3))
  if (!r.ok) throw new Error(r.reason)
  let g = r.game
  for (let i = 0; i < moves && !g.state.result; i++) {
    const next = playMove(g, botMove(g.state))
    if (!next.ok) throw new Error(next.reason)
    g = next.game
  }
  return g
}
const extra = { turnStartedAt: 0, chat: [] }

describe('save', () => {
  it('AC-DEMO-10: a saved game loads back to the same snapshot', () => {
    for (const n of [0, 1, 40]) {
      const game = played(n)
      const loaded = decodeSave(encodeSave(game))
      expect(loaded).not.toBeNull()
      expect(snapshot(loaded!, 0, extra)).toEqual(snapshot(game, 0, extra))
      expect(loaded!.moves).toEqual(game.moves)
    }
  })

  it('AC-DEMO-10: malformed data loads as nothing', () => {
    const good = JSON.parse(encodeSave(played(5)))
    const broken: unknown[] = [
      null,
      '',
      'not json',
      '[]',
      JSON.stringify({ ...good, v: 2 }),
      JSON.stringify({ ...good, seed: 'xyz' }),
      JSON.stringify({ ...good, seed: '' }),
      JSON.stringify({ ...good, setup: { seats: [], openingPoints: 30 } }),
      JSON.stringify({ ...good, moves: 'draw' }),
      JSON.stringify({ ...good, moves: [null] }),
      JSON.stringify({ ...good, moves: [{ type: 'drop', seat: 1 }] }),
    ]
    for (const text of broken) expect(decodeSave(text as string | null)).toBeNull()
  })

  it('AC-DEMO-10: a save with a refused move loads as nothing', () => {
    const good = JSON.parse(encodeSave(played(5)))
    const bad = { ...good, moves: [...good.moves, { type: 'play', table: [[0, 1, 2, 3, 4, 5, 6, 7]] }] }
    expect(decodeSave(JSON.stringify(bad))).toBeNull()
  })
})
