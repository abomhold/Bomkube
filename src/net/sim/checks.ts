// The safety properties from net.md ("Testing", "Which history wins"),
// written as checks over a finished simulation. Each returns a list of
// violations (empty when the property holds) so failures explain themselves.

import type { GameState } from '../../engine'
import type { LogNode } from '../log/history'
import type { Scenario, SimResult } from './sim'

/** Every peer ends on the same chain, and so does a fresh peer fed every event in another order. */
export function convergence(r: SimResult): string[] {
  const tip = r.union.tip().id
  return r.peers.flatMap((p) =>
    p.history.tip().id === tip
      ? []
      : [`peer ${p.seat} ends at depth ${p.history.tip().depth}, union at ${r.union.tip().depth}`],
  )
}

/** The side of a split holding a strict majority of seats, if any. */
export function majoritySide(groups: readonly number[]): number | null {
  const counts = new Map<number, number>()
  for (const g of groups) counts.set(g, (counts.get(g) ?? 0) + 1)
  for (const [g, c] of counts) if (c * 2 > groups.length) return g
  return null
}

/**
 * "A real move by the majority side is never undone": every real move signed by a
 * majority-side seat that is on a majority-side peer's chain when the split heals
 * is on the final chain.
 */
export function majorityMovesKept(s: Scenario, r: SimResult): string[] {
  const final = new Set(r.finalChain.map((n) => n.id))
  const out: string[] = []
  s.partitions.forEach((p, i) => {
    const side = majoritySide(p.groups)
    if (side === null) return
    const chains = r.snapshots.get(`heal:${i}`) ?? []
    chains.forEach((chain, peer) => {
      if (p.groups[peer] !== side) return
      for (const id of chain) {
        const n = r.union.node(id)
        if (n?.kind === 'move' && p.groups[n.seat!] === side && !final.has(id)) {
          out.push(`split ${i}: move at depth ${n.depth} by majority seat ${n.seat} was undone`)
        }
      }
    })
  })
  return [...new Set(out)]
}

/** "A take-back never wins once the next player has moved." */
export function takeBacksLose(r: SimResult): string[] {
  const final = new Set(r.finalChain.map((n) => n.id))
  return r.signed
    .filter((x) => x.kind === 'takeBack' && final.has(x.event.id))
    .map((x) => `take-back by seat ${x.seat} at t=${x.time} won`)
}

/** With timely players and reliable links, nobody is ever skipped. */
export function noVotesPassed(r: SimResult): string[] {
  return r.union
    .allNodes()
    .filter((n) => n.kind === 'vote')
    .map((n) => `${n.vote?.kind} of seat ${n.seat} passed at depth ${n.depth}`)
}

/**
 * "No majority anywhere: no votes pass, each group stalls." Nothing a peer adds to
 * its chain while split is a vote node. (After the split heals, votes cast on
 * different sides can combine and pass on an old node. That's harmless: a real
 * move at the same place beats the vote node at equal length.)
 */
export function noVotesWhileSplit(s: Scenario, r: SimResult): string[] {
  return s.partitions.flatMap((p, i) => {
    if (majoritySide(p.groups) !== null) return []
    const before = r.snapshots.get(`split:${i}`) ?? []
    const after = r.snapshots.get(`heal:${i}`) ?? []
    return after.flatMap((chain, peer) => {
      const old = new Set(before[peer])
      return chain
        .filter((id) => !old.has(id) && r.union.node(id)?.kind === 'vote')
        .map((id) => `split ${i}: peer ${peer} passed vote ${id.slice(0, 8)} with no majority`)
    })
  })
}

/**
 * The game goes on after each split heals: the final chain is longer than any chain at heal time,
 * unless a game had already ended there, which leaves nothing to add.
 */
export function progressAfterHeal(s: Scenario, r: SimResult): string[] {
  return s.partitions.flatMap((_, i) => {
    const longest = Math.max(...(r.snapshots.get(`heal:${i}`) ?? []).map((c) => c.length))
    const over = r.finalChain.at(-1)!.state.result !== undefined
    return over || r.finalChain.length > longest ? [] : [`no progress after heal ${i}`]
  })
}

export interface UndoStats {
  /** Real moves that some peer had on its chain but the final chain doesn't contain. */
  undone: number
  /** ...of which the next player had built on them (net.md calls these settled). */
  undoneAfterNextBuilt: number
  /** ...of which a majority of seats (author included) had made real moves on one chain through them. */
  undoneAfterMajorityBuilt: number
}

/** How often a move that looked settled was undone anyway (for the report, not a pass/fail check). */
export function undoStats(r: SimResult, seats: number): UndoStats {
  const final = new Set(r.finalChain.map((n) => n.id))
  const stats: UndoStats = { undone: 0, undoneAfterNextBuilt: 0, undoneAfterMajorityBuilt: 0 }
  for (const n of r.union.allNodes()) {
    if (n.kind !== 'move' || final.has(n.id)) continue
    stats.undone++
    if (r.union.children(n.id).some((c) => c.kind === 'move')) stats.undoneAfterNextBuilt++
    if ((maxBuilders(r, n) + 1) * 2 > seats) stats.undoneAfterMajorityBuilt++
  }
  return stats
}

/** The most distinct seats (other than the author) with real moves on any single path below `n`. */
function maxBuilders(r: SimResult, n: LogNode<GameState>): number {
  let best = 0
  const walk = (id: string, seen: Set<number>) => {
    best = Math.max(best, seen.size)
    for (const c of r.union.children(id)) {
      const add = c.kind === 'move' && c.seat !== n.seat && !seen.has(c.seat!)
      if (add) seen.add(c.seat!)
      walk(c.id, seen)
      if (add) seen.delete(c.seat!)
    }
  }
  walk(n.id, new Set())
  return best
}
