import { describe, expect, it } from 'vitest'
import { seatOnTurn } from '../engine'
import { type LocalGame, newGame } from './game'
import { defaultSetup, type LocalSetup } from './setup'
import { BOT_DELAY, createLocalSource } from './source'
import { fakeClock, seed } from './testing'

const game = (setup: LocalSetup, n = 1): LocalGame => {
  const r = newGame(setup, seed(n))
  if (!r.ok) throw new Error(r.reason)
  return r.game
}
const twoPeople: LocalSetup = {
  seats: [
    { name: 'Alex', bot: false },
    { name: 'Maya', bot: false },
    { name: 'Bot', bot: true },
  ],
  openingPoints: 30,
}

describe('one person against bots', () => {
  it('AC-DEMO-7: bots move by themselves after a delay until it is the person’s turn', () => {
    const clock = fakeClock()
    const source = createLocalSource(game(defaultSetup('Alex')), { clock })
    let calls = 0
    source.subscribe(() => calls++)
    source.start()
    clock.advance(BOT_DELAY * 10)
    expect(source.getSnapshot().turn.seat).toBe(0)
    expect(clock.pending()).toBe(0)
    const before = source.getSnapshot()
    source.draw()
    expect(source.getSnapshot().rack).toHaveLength(before.rack.length + 1)
    expect(source.getSnapshot().turn.seat).not.toBe(0)
    clock.advance(BOT_DELAY - 1)
    expect(source.getSnapshot().history).toHaveLength(before.history.length + 1)
    clock.advance(1)
    expect(source.getSnapshot().history).toHaveLength(before.history.length + 2)
    clock.advance(BOT_DELAY * 10)
    expect(source.getSnapshot().turn.seat).toBe(0)
    expect(source.getSnapshot().history).toHaveLength(before.history.length + 4)
    expect(calls).toBeGreaterThan(3)
  })

  it('AC-DEMO-7: a game where the person only draws ends with an engine result', () => {
    const clock = fakeClock()
    const source = createLocalSource(game(defaultSetup('Alex', 2), 7), { clock })
    source.start()
    for (let i = 0; i < 2000 && !source.getSnapshot().result; i++) {
      clock.advance(BOT_DELAY * 5)
      source.draw()
    }
    const result = source.getSnapshot().result
    expect(result).not.toBeNull()
    expect(result!.scores.reduce((a, b) => a + b, 0)).toBe(0)
    expect(source.game().state.result).toEqual(result)
  })

  it('AC-DEMO-7: bots wait for start() and stop after stop()', () => {
    const clock = fakeClock()
    const g = game(defaultSetup('Alex'))
    const source = createLocalSource(g, { clock })
    clock.advance(BOT_DELAY * 10)
    expect(source.game().moves).toHaveLength(0)
    source.start()
    source.stop()
    source.start()
    clock.advance(BOT_DELAY)
    // Stopping and starting again doesn't make a bot move twice at once.
    expect(source.game().moves.length).toBeLessThanOrEqual(1)
    source.stop()
    const n = source.game().moves.length
    clock.advance(BOT_DELAY * 10)
    expect(source.game().moves).toHaveLength(n)
  })

  it('AC-DEMO-6: moves are applied only on your turn, and a refused play changes nothing', () => {
    const clock = fakeClock()
    const source = createLocalSource(game(defaultSetup('Alex')), { clock })
    if (source.getSnapshot().turn.seat !== 0) {
      source.draw()
      source.play([[0, 1, 2]])
      expect(source.game().moves).toHaveLength(0)
      source.start()
      clock.advance(BOT_DELAY * 10)
    }
    const before = source.getSnapshot()
    source.play([[before.rack[0]!]])
    expect(source.getSnapshot()).toBe(before)
    source.draw()
    expect(source.game().moves.at(-1)).toEqual({ type: 'draw' })
  })

  it('AC-DEMO-9: with one person there is never a hand-over', () => {
    const clock = fakeClock()
    const source = createLocalSource(game(defaultSetup('Alex')), { clock })
    source.start()
    for (let i = 0; i < 8; i++) {
      expect(source.handover()).toBeNull()
      expect(source.getSnapshot().you).toBe(0)
      clock.advance(BOT_DELAY * 10)
      source.draw()
    }
  })

  it('calls onMove with the game after every move', () => {
    const clock = fakeClock()
    const seen: number[] = []
    const source = createLocalSource(game(defaultSetup('Alex')), { clock, onMove: (g) => seen.push(g.moves.length) })
    source.start()
    clock.advance(BOT_DELAY * 10)
    source.draw()
    expect(seen).toEqual(seen.map((_, i) => i + 1))
    expect(seen.length).toBeGreaterThan(0)
  })

  it('chat lines stay local and are trimmed', () => {
    const source = createLocalSource(game(defaultSetup('Alex')), { clock: fakeClock() })
    source.chat('   ')
    source.chat(' hello ')
    expect(source.getSnapshot().chat.map((m) => [m.seat, m.text])).toEqual([[0, 'hello']])
  })
})

describe('pass and play', () => {
  it('AC-DEMO-9: a hand-over is pending at the start and each time the turn reaches another person', () => {
    const clock = fakeClock()
    const source = createLocalSource(game(twoPeople), { clock })
    source.start()
    const humans = new Set([0, 1])
    const first = source.handover()
    expect(first).not.toBeNull()
    expect(humans.has(first!)).toBe(true)
    // Nobody can move while the hand-over is up.
    clock.advance(BOT_DELAY * 5)
    expect(seatOnTurn(source.game().state)).toBe(first)
    const n = source.game().moves.length
    source.draw()
    expect(source.game().moves).toHaveLength(n)

    source.reveal()
    expect(source.handover()).toBeNull()
    expect(source.getSnapshot().you).toBe(first)
    expect(source.getSnapshot().rack).toEqual(source.game().state.racks[first!])

    source.draw()
    clock.advance(BOT_DELAY * 5)
    const second = source.handover()
    expect(second).toBe(first === 0 ? 1 : 0)
    // The rack on screen is still the first person's until the hand-over is accepted.
    expect(source.getSnapshot().you).toBe(first)
    source.reveal()
    expect(source.getSnapshot().you).toBe(second)
    expect(source.getSnapshot().rack).toEqual(source.game().state.racks[second!])
  })

  it('AC-DEMO-9: no hand-over once the game is over', () => {
    const clock = fakeClock()
    const source = createLocalSource(game(twoPeople, 4), { clock })
    source.start()
    for (let i = 0; i < 3000 && !source.getSnapshot().result; i++) {
      source.reveal()
      source.draw()
      clock.advance(BOT_DELAY * 3)
    }
    expect(source.getSnapshot().result).not.toBeNull()
    expect(source.handover()).toBeNull()
  })
})
