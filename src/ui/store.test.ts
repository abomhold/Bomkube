import { describe, expect, it } from 'vitest'
import { mockRules } from './mock/rules'
import { findScenario } from './mock/scenarios'
import { createMockSource, type MockClock } from './mock/source'
import { createGameStore } from './store'

const clock: MockClock = { now: () => 0, later: () => {} }

function setup(id = 'mockup') {
  const sc = findScenario(id)
  const source = createMockSource(sc.snapshot(0), clock)
  const store = createGameStore(source, mockRules, { draft: sc.draft, selected: sc.selected })
  return { sc, source, store, s: () => store.getState() }
}

describe('game store', () => {
  it('starts from the scenario draft with a selected tile', () => {
    const { s, sc } = setup()
    expect(s().arr.table).toHaveLength(6)
    expect(s().arr.selected).toBe(sc.selected)
  })

  it('tap-to-place: selected rack tile onto a set, next to the tapped tile', () => {
    const { s } = setup()
    const run = s().arr.table[5]! // blue 8 9 10
    s().tap(s().arr.selected!) // deselect orange 8
    const blue11 = s().arr.rack.find((id) => id === 10 /* blue 11 */)!
    s().tap(blue11)
    s().tap(run[2]!, 'after')
    expect(s().arr.table[5]).toEqual([...run, blue11])
  })

  it('tap on empty table starts a set; tap on rack sends a placed tile back', () => {
    const { s } = setup()
    const orange8 = s().arr.selected!
    s().tapTable()
    expect(s().arr.table.at(-1)).toEqual([orange8])
    s().tap(orange8)
    s().tapRack()
    expect(s().arr.rack.at(-1)).toBe(orange8)
  })

  it('done commits only a legal play, and the source result rebases without a banner', () => {
    const { s, source } = setup()
    s().done() // 27 points: not enough to open
    expect(source.getSnapshot().sending).toBe(false)
    // Add blue 11 to make 8-9-10-11 = 38.
    s().tap(s().arr.selected!)
    s().place(10, { to: 'set', set: 5, index: 3 })
    s().done()
    expect(source.getSnapshot().sending).toBe(true)
    expect(s().arr.table).toEqual(source.getSnapshot().table)
    expect(s().rebased).toBe(false)
  })

  it('draw & pass resets the arrangement and draws', () => {
    const { s, source } = setup()
    s().drawAndPass()
    expect(source.getSnapshot().turn.seat).toBe(1)
    expect(s().arr.table).toHaveLength(5)
    expect(s().arr.rack).toHaveLength(18)
  })

  it('sorts the rack', () => {
    const { s } = setup('mail')
    s().sort('colour')
    const rack = s().arr.rack
    expect(rack.at(-1)).toBe(105) // joker last
  })
})
