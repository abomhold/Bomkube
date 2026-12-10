import { describe, expect, it } from 'vitest'
import {
  changedSets,
  isDirty,
  moveTile,
  placedThisTurn,
  rebase,
  reset,
  select,
  setRackOrder,
  startArrangement,
  undo,
} from './arrangement'

// Plain numbers stand in for tile ids; the reducer doesn't care what they mean.
const start = () => startArrangement([[1, 2, 3]], [10, 11, 12])

describe('moveTile', () => {
  it('starts a new set from the rack', () => {
    const a = moveTile(start(), 10, { to: 'new' }, true)
    expect(a.table).toEqual([[1, 2, 3], [10]])
    expect(a.rack).toEqual([11, 12])
    expect(placedThisTurn(a)).toEqual(new Set([10]))
    expect(isDirty(a)).toBe(true)
    expect(changedSets(a)).toEqual([false, true])
  })

  it('inserts into a set at a position', () => {
    const a = moveTile(start(), 11, { to: 'set', set: 0, index: 0 }, true)
    expect(a.table).toEqual([[11, 1, 2, 3]])
    expect(changedSets(a)).toEqual([true])
  })

  it('moves within a set, counting the index as shown', () => {
    const a = moveTile(start(), 1, { to: 'set', set: 0, index: 3 }, true)
    expect(a.table).toEqual([[2, 3, 1]])
  })

  it('drops sets that become empty', () => {
    let a = moveTile(start(), 10, { to: 'new' }, true)
    a = moveTile(a, 10, { to: 'set', set: 0, index: 3 }, true)
    expect(a.table).toEqual([[1, 2, 3, 10]])
  })

  it('lets a placed tile go back to the rack', () => {
    let a = moveTile(start(), 10, { to: 'new' }, true)
    a = moveTile(a, 10, { to: 'rack', index: 0 }, true)
    expect(a.rack).toEqual([10, 11, 12])
    expect(a.table).toEqual([[1, 2, 3]])
    expect(isDirty(a)).toBe(false)
  })

  it('never lets a table tile go to the rack', () => {
    const a = start()
    expect(moveTile(a, 1, { to: 'rack' }, true)).toBe(a)
  })

  it('only reorders the rack when it is not your turn', () => {
    const a = start()
    expect(moveTile(a, 10, { to: 'new' }, false)).toBe(a)
    expect(moveTile(a, 1, { to: 'new' }, false)).toBe(a)
    expect(moveTile(a, 10, { to: 'rack', index: 3 }, false).rack).toEqual([11, 12, 10])
  })

  it('ignores unknown tiles and clears selection', () => {
    const a = select(start(), 10)
    expect(a.selected).toBe(10)
    expect(moveTile(a, 99, { to: 'new' }, true)).toBe(a)
    expect(moveTile(a, 10, { to: 'new' }, true).selected).toBeNull()
  })
})

describe('undo and reset', () => {
  it('undoes one step at a time', () => {
    let a = moveTile(start(), 10, { to: 'new' }, true)
    a = moveTile(a, 11, { to: 'set', set: 1, index: 1 }, true)
    a = undo(a)
    expect(a.table).toEqual([[1, 2, 3], [10]])
    a = undo(a)
    expect(a.table).toEqual([[1, 2, 3]])
    expect(undo(a)).toBe(a)
  })

  it('reset restores the table and keeps the rack order', () => {
    let a = setRackOrder(start(), [12, 11, 10])
    a = moveTile(a, 11, { to: 'new' }, true)
    a = moveTile(a, 1, { to: 'set', set: 1, index: 0 }, true)
    a = reset(a)
    expect(a.table).toEqual([[1, 2, 3]])
    expect(a.rack).toEqual([12, 10, 11])
  })
})

describe('rebase', () => {
  it('takes the new table and keeps rack order, returning placed tiles', () => {
    let a = setRackOrder(start(), [12, 10, 11])
    a = moveTile(a, 10, { to: 'new' }, true)
    const b = rebase(a, [[1, 2, 3, 4]], [10, 11, 12, 13])
    expect(b.table).toEqual([[1, 2, 3, 4]])
    expect(b.rack).toEqual([12, 11, 10, 13])
    expect(b.past).toEqual([])
  })

  it('keeps a selected rack tile when someone else moves', () => {
    const a = select(start(), 11)
    expect(rebase(a, [[1, 2, 3, 4]], [10, 11, 12]).selected).toBe(11)
    // …but not if the tile is no longer in the rack.
    expect(rebase(a, [[1, 2, 3, 11]], [10, 12]).selected).toBeNull()
  })
})
