// Which history wins (net.md, "Which history wins"):
//
//   1. The longest valid chain wins.
//   2. At equal length, at the first place two chains differ, a real move
//      beats a vote node, then the lower ID wins.
//
// Walking down from genesis and, at every node, taking the child whose
// subtree reaches deepest (ties broken by rule 2) picks exactly that chain:
// the first place two candidate chains differ is a node where we compare
// their two children.

export type NodeKind = 'genesis' | 'move' | 'vote'

export interface ForkNode {
  readonly id: string
  readonly kind: NodeKind
}

/** Negative if `a` should be preferred over `b`. `reachA`/`reachB` are the deepest depths below each. */
export function compareBranches(a: ForkNode, reachA: number, b: ForkNode, reachB: number): number {
  if (reachA !== reachB) return reachB - reachA
  if (a.kind !== b.kind) return a.kind === 'move' ? -1 : b.kind === 'move' ? 1 : 0
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

export interface Tree<N extends ForkNode> {
  root: N
  children(id: string): readonly N[]
  /** Depth of the deepest node in the subtree under (and including) `id`. */
  reach(id: string): number
}

/** The winning chain, genesis first. */
export function winningChain<N extends ForkNode>(tree: Tree<N>): N[] {
  const chain = [tree.root]
  let cur = tree.root
  for (;;) {
    const kids = tree.children(cur.id)
    if (kids.length === 0) return chain
    let best = kids[0]!
    for (let i = 1; i < kids.length; i++) {
      const k = kids[i]!
      if (compareBranches(k, tree.reach(k.id), best, tree.reach(best.id)) < 0) best = k
    }
    chain.push(best)
    cur = best
  }
}
