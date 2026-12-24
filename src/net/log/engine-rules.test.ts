import { hexToBytes } from '@noble/hashes/utils.js'
import { describe, expect, it } from 'vitest'
import { apply, defaultConfig, type GameState, init, type Move, stateHash } from '../../engine'
import { type PlayerMove, engineRules as R } from './engine-rules'
import type { RulesResult } from './rules'
import { moveOn, playOrDraw, SEED, table, voteOn } from './testkit'

const config = defaultConfig(4)
const must = (r: RulesResult<GameState>): GameState => {
  if (!r.ok) throw new Error(r.error)
  return r.state
}
const start = () => must(R.init(config, 4, SEED))
/** The same move made on the engine directly. */
const direct = (s: GameState, move: Move): GameState => {
  const r = apply(s, move)
  if (!r.ok) throw new Error(r.error.message)
  return r.value
}
const played = (): GameState => {
  let s = start()
  while (!s.result) s = must(R.apply(s, playOrDraw(s)))
  return s
}

describe('parseConfig', () => {
  it('AC-NET-1: takes a config the engine can deal to that many seats, known fields only', () => {
    expect(R.parseConfig(JSON.parse(JSON.stringify(config)), 4)).toEqual(config)
    expect(R.parseConfig({ ...config, extra: 1 }, 4)).toEqual(config)
  })

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['text', 'config'],
    ['a list', []],
    ['a missing field', { ...config, copies: undefined }],
    ['a number as text', { ...config, copies: '2' }],
    ['a fraction', { ...config, handSize: 13.5 }],
    ['hands the tiles do not cover', { ...config, handSize: 27 }], // 4 * 27 > 106
  ])('AC-NET-1: refuses %s', (_, raw) => {
    expect(R.parseConfig(raw, 4)).toBeNull()
  })

  it('AC-NET-1: the same config can be fine for fewer seats', () => {
    expect(R.parseConfig({ ...config, handSize: 27 }, 3)).not.toBeNull()
    expect(R.parseConfig(config, 11)).toBeNull()
  })
})

describe('parseMove', () => {
  it('AC-NET-2: takes a draw and a play', () => {
    expect(R.parseMove({ type: 'draw' })).toEqual({ type: 'draw' })
    expect(R.parseMove({ type: 'play', table: [[1, 2, 3], []] })).toEqual({ type: 'play', table: [[1, 2, 3], []] })
  })

  it.each([
    ['skip', { type: 'skip' }],
    ['drop', { type: 'drop', seat: 1 }],
    ['an unknown type', { type: 'cheat' }],
    ['a draw with a table', { type: 'draw', table: [] }],
    ['a play with no table', { type: 'play' }],
    ['a play with an extra field', { type: 'play', table: [], rack: [] }],
    ['a table that is not a list', { type: 'play', table: 'x' }],
    ['a set that is not a list', { type: 'play', table: [1] }],
    ['a tile that is not an integer', { type: 'play', table: [[1, 2.5, 3]] }],
    ['a tile sent as text', { type: 'play', table: [['1', 2, 3]] }],
    ['null', null],
    ['text', 'draw'],
    ['a list', [{ type: 'draw' }]],
  ])('AC-NET-2: refuses %s', (_, raw) => {
    expect(R.parseMove(raw)).toBeNull()
  })
})

describe('init', () => {
  it('AC-NET-3: deals what the engine deals for the seed as 32 bytes', () => {
    const r = init(config, 4, hexToBytes(SEED))
    expect(start()).toEqual(r.ok && r.value)
  })

  it.each(['', 'aa', 'A'.repeat(64), 'z'.repeat(64), `${SEED}\n`])('AC-NET-3: refuses the seed %j', (seed) => {
    expect(R.init(config, 4, seed)).toMatchObject({ ok: false })
  })

  it('AC-NET-3: passes on the engine’s refusal', () => {
    expect(R.init(config, 11, SEED)).toMatchObject({ ok: false, error: expect.stringMatching(/^bad-seat-count: /) })
  })
})

describe('turns', () => {
  it('AC-NET-4: names the seat on turn, and nobody once the game has a result', () => {
    const s = start()
    expect(R.seatOnTurn(s)).toBe(s.order[0])
    expect(R.seatOnTurn(played())).toBeNull()
  })

  it('AC-NET-5: a skip draws timeoutDraw tiles and passes the turn', () => {
    const s = must(R.init({ ...config, timeoutDraw: 3 }, 4, SEED))
    const next = must(R.skip(s))
    expect(next).toEqual(direct(s, { type: 'skip' }))
    expect(next.racks[s.order[0]!]).toHaveLength(17)
    expect(R.seatOnTurn(next)).toBe(s.order[1])
  })

  it('AC-NET-5: a drop takes that seat out of the game, once', () => {
    const s = start()
    const gone = s.order[2]!
    const next = must(R.drop(s, gone))
    expect(next).toEqual(direct(s, { type: 'drop', seat: gone }))
    expect(R.isActive(s, gone)).toBe(true)
    expect(R.isActive(next, gone)).toBe(false)
    expect(R.isActive(next, 9)).toBe(false)
    expect(R.drop(next, gone)).toMatchObject({ ok: false, error: expect.stringMatching(/^seat-inactive: /) })
  })

  it('AC-NET-6: an illegal move fails with the engine’s error code and leaves the state alone', () => {
    const s = start()
    const before = stateHash(s)
    expect(R.apply(s, { type: 'play', table: [] })).toMatchObject({
      ok: false,
      error: expect.stringMatching(/^nothing-played: /),
    })
    expect(R.stateHash(s)).toBe(before)
  })
})

describe('a whole game through the log', () => {
  it('AC-NET-7: signed, sent as JSON and replayed, it ends in the same engine state on every peer', () => {
    const t = table(4, { config })
    const a = t.history()
    const b = t.history()
    let expected = start()
    const send = (e: unknown) => {
      const wire = JSON.stringify(e)
      expect(a.add(JSON.parse(wire)).status).toBe('added')
      expect(b.add(JSON.parse(wire)).status).toBe('added')
    }
    for (let turn = 0; !a.tip().state.result; turn++) {
      const at = a.tip()
      const onTurn = R.seatOnTurn(at.state) as number
      const others = [0, 1, 2, 3].filter((s) => s !== onTurn && R.isActive(at.state, s))
      if (turn === 5) {
        // The player on turn is slow: everyone else votes to skip.
        for (const v of others) send(voteOn(t, at.id, v, 'skip', onTurn))
        expected = direct(expected, { type: 'skip' })
      } else if (turn === 10) {
        for (const v of others) send(voteOn(t, at.id, v, 'drop', onTurn))
        expected = direct(expected, { type: 'drop', seat: onTurn })
      } else {
        const move: PlayerMove = playOrDraw(at.state)
        send(moveOn(t, at, move))
        expected = direct(expected, move)
      }
      expect(a.tip().depth).toBe(turn + 1)
    }
    expect(a.tip().state).toEqual(expected)
    expect(b.tip().state).toEqual(expected)
    expect(b.tip().id).toBe(a.tip().id)
    expect(R.stateHash(b.tip().state)).toBe(stateHash(expected))
    expect(a.chain().filter((n) => n.kind === 'vote')).toHaveLength(2)
  })
})
