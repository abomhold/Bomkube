// Concrete cases where net.md's wording promises more than the protocol gives.
// They pin down current behaviour; see "Simulator findings" in net.md.

import { describe, expect, it } from 'vitest'
import { History, voteNodeId } from '../log/history'
import { moveOn, table, voteOn } from '../log/testkit'
import { toyRules } from '../log/toy-rules'

// Five seats; with the fixture seed, seat 0 starts and turns go 0, 1, 2, 3, 4.
function game() {
  const t = table(5)
  const g = t.history()
  expect(toyRules.seatOnTurn(g.root.state)).toBe(0)
  return { t, root: g.root }
}

describe('findings', () => {
  it('a move the next player built on is still undone if a majority never saw either', () => {
    const { t, root } = game()
    // Seats 0 and 1 are cut off from 2, 3, 4. On their side, 0 moves and 1 builds on it.
    const minority = t.history()
    const m0 = moveOn(t, root)
    minority.add(m0)
    const m1 = moveOn(t, minority.tip())
    minority.add(m1)
    // The majority times out 0, then 1, then 2 plays: one node longer.
    const majority = t.history()
    for (const v of [2, 3, 4]) majority.add(voteOn(t, root.id, v, 'skip', 0))
    const v0 = majority.tip()
    for (const v of [2, 3, 4]) majority.add(voteOn(t, v0.id, v, 'skip', 1))
    const m2 = moveOn(t, majority.tip())
    majority.add(m2)
    // When the split heals, m0 and m1 lose, though m0 looked "settled".
    for (const e of [m0, m1]) majority.add(e)
    expect(majority.tip().id).toBe(m2.id)
    expect(majority.chain().map((n) => n.id)).not.toContain(m0.id)
  })

  it('a take-back wins if the mover shows each side of a split a different move', () => {
    const { t, root } = game()
    const honest = moveOn(t, root, { type: 'play', n: 1 })
    const takeBack = moveOn(t, root, { type: 'draw' })
    const h = new History(toyRules, t.crypto, t.genesis)
    // Seat 1 (cut off with seat 0) builds on the move it was shown.
    h.add(honest)
    h.add(moveOn(t, h.node(honest.id)!))
    // The majority was shown the other move, skips seat 1 there, and plays on.
    h.add(takeBack)
    const tb = h.node(takeBack.id)!
    for (const v of [2, 3, 4]) h.add(voteOn(t, tb.id, v, 'skip', 1))
    const after = h.node(voteNodeId(tb.id, 'skip', 1))!
    h.add(moveOn(t, after))
    expect(h.chain().map((n) => n.id)).toContain(takeBack.id)
    expect(h.equivocations()).toEqual([{ prev: root.id, seat: 0, moves: [honest.id, takeBack.id] }])
  })

  it('skip votes cast on different sides of a split combine after it heals, but lose to the real move', () => {
    const { t, root } = game()
    const h = t.history()
    // Seat 0 is alone and moves; {1, 2} and {3, 4} each vote to skip it, which can't pass on either side.
    const m = moveOn(t, root)
    for (const v of [1, 2, 3]) h.add(voteOn(t, root.id, v, 'skip', 0))
    h.add(m)
    expect(h.node(voteNodeId(root.id, 'skip', 0))).toBeDefined()
    expect(h.tip().id).toBe(m.id)
  })
})
