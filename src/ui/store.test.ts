import { describe, expect, it } from 'vitest'
import { mockRules } from './mock/rules'
import { findScenario } from './mock/scenarios'
import { createMockSource, type MockClock } from './mock/source'
import { sortByColour, sortByValue } from './model/tiles'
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

  it('AC-UI-14: tap on empty table starts a set; tap on rack sends a placed tile back to its sorted place', () => {
    const { s, sc } = setup()
    const orange8 = s().arr.selected!
    s().tapTable()
    expect(s().arr.table.at(-1)).toEqual([orange8])
    s().tap(orange8)
    s().tapRack()
    expect(s().arr.rack).toEqual(sortByValue(sc.snapshot(0).deck, s().arr.rack))
    expect(s().arr.rack).toContain(orange8)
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

  // docs/ui.md, "Sorted rack and scroll hints".
  const byValue = (st: ReturnType<typeof setup>) => sortByValue(st.s().snap.deck, st.s().arr.rack)
  const byColour = (st: ReturnType<typeof setup>) => sortByColour(st.s().snap.deck, st.s().arr.rack)

  it('AC-UI-13: opens sorted by number, whatever order the rack arrives in', () => {
    const sc = findScenario('mail')
    const snap = sc.snapshot(0)
    const source = createMockSource({ ...snap, rack: [...snap.rack].reverse() }, clock)
    const store = createGameStore(source, mockRules)
    expect(store.getState().sortedBy).toBe('value')
    expect(store.getState().arr.rack).toEqual(sortByValue(snap.deck, snap.rack))
  })

  it('AC-UI-14: a drawn tile goes to its sorted place, in either order', () => {
    for (const by of ['value', 'colour'] as const) {
      const st = setup()
      st.s().sort(by)
      st.s().drawAndPass()
      expect(st.s().arr.rack).toHaveLength(18)
      expect(st.s().arr.rack).toEqual(by === 'value' ? byValue(st) : byColour(st))
    }
  })

  it('AC-UI-14: undo and reset put tiles back sorted, and sorting is not an undo step', () => {
    const st = setup()
    const steps = st.s().arr.past.length
    st.s().sort('colour')
    expect(st.s().arr.past).toHaveLength(steps)
    st.s().tapTable() // places orange 8
    st.s().sort('value')
    st.s().undo()
    expect(st.s().arr.rack).toEqual(byValue(st))
    st.s().tap(st.s().arr.rack[0]!)
    st.s().tapTable()
    st.s().reset()
    expect(st.s().arr.rack).toEqual(byValue(st))
  })

  it('AC-UI-14: dropping a rack tile on the sorted rack changes nothing and adds no undo step', () => {
    const { s } = setup()
    const { rack, past, selected } = s().arr
    s().place(rack[0]!, { to: 'rack' })
    expect(s().arr.rack).toEqual(rack)
    expect(s().arr.past).toHaveLength(past.length)
    expect(selected).not.toBeNull()
    s().tapRack()
    expect(s().arr.past).toHaveLength(past.length)
    expect(s().arr.selected).toBeNull()
  })

  it('AC-UI-15: arranging by hand turns sorting off until the sort button', () => {
    const st = setup()
    const before = st.s().arr.rack
    const last = before.at(-1)!
    const steps = st.s().arr.past.length
    st.s().place(before[0]!, { to: 'rack', index: 1 }) // dropped back where it was
    expect(st.s().sortedBy).toBe('value')
    st.s().place(last, { to: 'rack', index: 0 })
    expect(st.s().sortedBy).toBeNull()
    expect(st.s().arr.rack).toEqual([last, ...before.slice(0, -1)])
    st.s().undo() // takes back the last table change, keeps the hand-made order
    expect(st.s().arr.rack[0]).toBe(last)
    expect(st.s().sortedBy).toBeNull()
    expect(st.s().arr.past).toHaveLength(steps - 1) // tidying the rack is not an undo step
    st.s().drawAndPass()
    expect(st.s().arr.rack[0]).toBe(last)
    expect(st.s().arr.rack.at(-1)).not.toBe(before.at(-2)) // the draw went on the end
    st.s().sort('value')
    expect(st.s().arr.rack).toEqual(byValue(st))
  })

  // Review fixes (docs/ui.md: "History and replay", "Rebasing a turn", "Interaction").
  it('looking at an earlier turn is read-only: taps and drops do not touch the live table', () => {
    const { s } = setup()
    const before = s().arr.table
    s().view(5)
    s().tapTable() // orange 8 is selected
    s().tap(before[0]![0]!, 'after')
    s().place(10, { to: 'new' })
    expect(s().arr.table).toEqual(before)
    s().view(null)
    s().tapTable()
    expect(s().arr.table).toHaveLength(before.length + 1)
  })

  it('tapping a rack tile while a table tile that cannot come back is selected selects the rack tile', () => {
    const { s } = setup()
    const committed = s().arr.table[0]![0]! // red 9, on the table since before this turn
    s().tap(s().arr.selected!) // clear orange 8
    s().tap(committed)
    expect(s().arr.selected).toBe(committed)
    const rackTile = s().arr.rack[0]!
    s().tap(rackTile)
    expect(s().arr.selected).toBe(rackTile)
  })

  it('does not call our own move a surprise when the source reorders the table (canonical sets)', () => {
    const sc = findScenario('mockup')
    const inner = createMockSource(sc.snapshot(0), clock)
    // Like the engine: stores sets in its own order, and tiles within a group in its own order.
    const source = {
      ...inner,
      play: (t: number[][]) => inner.play([...t].reverse().map((x) => [...x].sort((a, b) => a - b))),
    }
    const store = createGameStore(source, mockRules, { draft: sc.draft })
    store.getState().place(10, { to: 'set', set: 5, index: 0 }) // blue 11 in front: 11 8 9 10 is invalid…
    store.getState().undo()
    store.getState().place(10, { to: 'set', set: 5, index: 3 })
    store.getState().done()
    expect(source.getSnapshot().sending).toBe(true)
    expect(store.getState().rebased).toBe(false)
  })
})
