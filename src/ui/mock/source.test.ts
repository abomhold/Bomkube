import { describe, expect, it } from 'vitest'
import { findScenario } from './scenarios'
import { createMockSource, type MockClock } from './source'

function fakeClock() {
  let now = 1_000_000
  const queue: Array<{ at: number; fn: () => void }> = []
  const clock: MockClock = { now: () => now, later: (fn, ms) => void queue.push({ at: now + ms, fn }) }
  const runAll = () => {
    while (queue.length) {
      queue.sort((a, b) => a.at - b.at)
      const next = queue.shift()!
      now = next.at
      next.fn()
    }
  }
  return { clock, runAll, now: () => now }
}

describe('mock source', () => {
  it('plays a move, then the others draw and it comes back to you', () => {
    const { clock, runAll } = fakeClock()
    const scenario = findScenario('mockup')
    const src = createMockSource(scenario.snapshot(clock.now()), clock)
    const before = src.getSnapshot()
    const newTable = [...before.table, ...scenario.draft!]
    let changes = 0
    src.subscribe(() => changes++)

    src.play(newTable)
    expect(src.getSnapshot().sending).toBe(true)
    expect(src.getSnapshot().rack).toHaveLength(before.rack.length - 3)

    runAll()
    const after = src.getSnapshot()
    expect(after.sending).toBe(false)
    expect(after.turn.seat).toBe(0)
    expect(after.history.slice(-4).map((e) => e.action.kind)).toEqual(['opened', 'drew', 'drew', 'drew'])
    expect(after.players[0]!.opened).toBe(true)
    expect(after.history.at(-4)!.action).toEqual({ kind: 'opened', tiles: 3, points: 27 })
    expect(after.poolCount).toBe(before.poolCount - 3)
    expect(changes).toBeGreaterThan(5)
  })

  it('draws a tile that is not already in play', () => {
    const { clock } = fakeClock()
    const src = createMockSource(findScenario('mockup').snapshot(clock.now()), clock)
    const { rack, table } = src.getSnapshot()
    src.draw()
    const drawn = src.getSnapshot().rack.at(-1)!
    expect([...rack, ...table.flat()]).not.toContain(drawn)
    expect(src.getSnapshot().turn.seat).toBe(1)
  })

  it('ignores moves when it is not your turn', () => {
    const { clock } = fakeClock()
    const src = createMockSource(findScenario('mail').snapshot(clock.now()), clock)
    const before = src.getSnapshot()
    src.draw()
    expect(src.getSnapshot()).toBe(before)
  })

  it('votes once and dismisses notices', () => {
    const { clock } = fakeClock()
    const src = createMockSource(findScenario('ten').snapshot(clock.now()), clock)
    src.vote('vote-1', true)
    src.vote('vote-1', true)
    const n = src.getSnapshot().notices[0]!
    expect(n.kind === 'skip-vote' && [n.yes, n.myVote]).toEqual([4, true])
    src.dismiss('vote-1')
    expect(src.getSnapshot().notices).toEqual([])
  })

  it('every scenario has unique tile ids and valid rack/table split', () => {
    for (const id of ['mockup', 'ten', 'mail', 'six']) {
      const s = findScenario(id).snapshot(0)
      const all = [...s.table.flat(), ...s.rack]
      expect(new Set(all).size, id).toBe(all.length)
    }
  })
})
