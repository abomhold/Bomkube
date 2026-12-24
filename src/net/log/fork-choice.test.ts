import { describe, expect, it } from 'vitest'
import { compareBranches, type ForkNode, winningChain } from './fork-choice'

const n = (id: string, kind: ForkNode['kind'] = 'move'): ForkNode => ({ id, kind })

describe('compareBranches', () => {
  it('AC-NET-22: prefers the deeper branch, then a move over a vote, then the lower ID', () => {
    expect(compareBranches(n('b'), 5, n('a'), 4)).toBeLessThan(0)
    expect(compareBranches(n('b'), 4, n('a', 'vote'), 4)).toBeLessThan(0)
    expect(compareBranches(n('a', 'vote'), 4, n('b'), 4)).toBeGreaterThan(0)
    expect(compareBranches(n('a'), 4, n('b'), 4)).toBeLessThan(0)
    expect(compareBranches(n('a', 'vote'), 4, n('b', 'vote'), 4)).toBeLessThan(0)
    expect(compareBranches(n('a'), 4, n('a'), 4)).toBe(0)
  })
})

describe('winningChain', () => {
  it('AC-NET-22: follows the deepest subtree, breaking ties at the first difference', () => {
    // root ─ a(vote) ─ c
    //      └ b(move) ─ d      equal length: b's move beats a's vote
    //      └ e(move)          shorter
    const kids: Record<string, ForkNode[]> = {
      r: [n('a', 'vote'), n('b'), n('e')],
      a: [n('c')],
      b: [n('d')],
    }
    const reach: Record<string, number> = { r: 2, a: 2, b: 2, e: 1, c: 2, d: 2 }
    const chain = winningChain({ root: n('r', 'genesis'), children: (id) => kids[id] ?? [], reach: (id) => reach[id]! })
    expect(chain.map((x) => x.id)).toEqual(['r', 'b', 'd'])
  })
})
