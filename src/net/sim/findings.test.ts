// Concrete cases where net.md's wording promises more than the protocol gives.
// They pin down current behaviour; see "Simulator findings" in net.md.

import { describe, expect, it } from 'vitest'
import { voteNodeId } from '../log/history'
import { easyConfig, moveOn, playOrDraw, somePlay, table, voteOn } from '../log/testkit'

// Five seats, named by turn order: `a` moves first, then b, c, d, e.
function game() {
  const t = table(5)
  const { root } = t.history()
  return { t, root, seats: root.state.order as [number, number, number, number, number] }
}

describe('findings', () => {
  it('a move the next player built on is still undone if a majority never saw either', () => {
    const { t, root, seats } = game()
    const [a, b, c, d, e] = seats
    // a and b are cut off from c, d, e. On their side, a moves and b builds on it.
    const minority = t.history()
    const m0 = moveOn(t, root)
    minority.add(m0)
    const m1 = moveOn(t, minority.tip())
    minority.add(m1)
    // The majority times out a, then b, then c plays: one node longer.
    const majority = t.history()
    for (const v of [c, d, e]) majority.add(voteOn(t, root.id, v, 'skip', a))
    const v0 = majority.tip()
    for (const v of [c, d, e]) majority.add(voteOn(t, v0.id, v, 'skip', b))
    const m2 = moveOn(t, majority.tip())
    majority.add(m2)
    // When the split heals, m0 and m1 lose, though m0 looked "settled".
    for (const m of [m0, m1]) majority.add(m)
    expect(majority.tip().id).toBe(m2.id)
    expect(majority.chain().map((n) => n.id)).not.toContain(m0.id)
  })

  it('a take-back wins if the mover shows each side of a split a different move', () => {
    const { t, root, seats } = game()
    const [a, b, c, d, e] = seats
    const honest = moveOn(t, root, somePlay(root.state))
    const takeBack = moveOn(t, root, { type: 'draw' })
    const h = t.history()
    // b (cut off with a) builds on the move it was shown.
    h.add(honest)
    h.add(moveOn(t, h.node(honest.id)!))
    // The majority was shown the other move, skips b there, and plays on.
    h.add(takeBack)
    const tb = h.node(takeBack.id)!
    for (const v of [c, d, e]) h.add(voteOn(t, tb.id, v, 'skip', b))
    const after = h.node(voteNodeId(tb.id, 'skip', b))!
    h.add(moveOn(t, after))
    expect(h.chain().map((n) => n.id)).toContain(takeBack.id)
    expect(h.equivocations()).toEqual([{ prev: root.id, seat: a, moves: [honest.id, takeBack.id] }])
  })

  it('skip votes cast on different sides of a split combine after it heals, but lose to the real move', () => {
    const { t, root, seats } = game()
    const [a, b, c, d] = seats
    const h = t.history()
    // a is alone and moves; {b, c} and {d, e} each vote to skip it, which can't pass on either side.
    const m = moveOn(t, root)
    for (const v of [b, c, d]) h.add(voteOn(t, root.id, v, 'skip', a))
    h.add(m)
    expect(h.node(voteNodeId(root.id, 'skip', a))).toBeDefined()
    expect(h.tip().id).toBe(m.id)
  })

  it('a player who goes out while cut off loses the win once the majority has skipped them and played on', () => {
    // Three-tile hands: find a deal where the first player can go out at once.
    const config = { ...easyConfig(5), handSize: 3 }
    let t = table(5, { config })
    let win = null
    for (let i = 1; !win; i++) {
      t = table(5, { config, seed: i.toString(16).padStart(64, '0') })
      const { root } = t.history()
      const move = playOrDraw(root.state)
      if (move.type === 'play' && move.table.flat().length === 3) win = moveOn(t, root, move)
    }
    const h = t.history()
    const root = h.root
    const [a, b, c, d] = root.state.order as [number, number, number, number, number]
    h.add(win)
    expect(h.tip().state.result).toMatchObject({ reason: 'out', winner: a })
    // The others never saw it: they skip a, and b draws.
    for (const v of [b, c, d]) h.add(voteOn(t, root.id, v, 'skip', a))
    expect(h.tip().id).toBe(win.id) // at equal length the real move still wins
    h.add(moveOn(t, h.node(voteNodeId(root.id, 'skip', a))!, { type: 'draw' }))
    expect(h.chain().map((n) => n.id)).not.toContain(win.id)
    expect(h.tip().state.result).toBeUndefined()
  })
})
