// The safety properties from net.md, checked over random schedules.
// Run more cases with e.g. `SIM_RUNS=500 pnpm test src/net/sim`.

import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import {
  convergence,
  majorityMovesKept,
  noVotesPassed,
  noVotesWhileSplit,
  progressAfterHeal,
  takeBacksLose,
} from './checks'
import {
  chaosScenario,
  majoritySplitScenario,
  noMajoritySplitScenario,
  shortGameSplitScenario,
  takeBackScenario,
  timelyScenario,
} from './scenarios'
import { runSim } from './sim'

const runs = Number(process.env.SIM_RUNS ?? 12)
// Generous: case count scales with SIM_RUNS.
const LONG = 600_000
const opts = { numRuns: runs, seed: Number(process.env.SIM_SEED ?? 20261209) }

describe('simulator properties', () => {
  it(
    'AC-NET-25: timely players on reliable links: everyone converges and nobody is skipped',
    async () => {
      await fc.assert(
        fc.property(timelyScenario, (s) => {
          const r = runSim(s)
          expect([...convergence(r), ...noVotesPassed(r)]).toEqual([])
        }),
        opts,
      )
    },
    LONG,
  )

  it(
    'AC-NET-26: a take-back never wins once the next player has moved',
    async () => {
      await fc.assert(
        fc.property(takeBackScenario, (s) => {
          const r = runSim(s)
          expect([...convergence(r), ...takeBacksLose(r)]).toEqual([])
          expect(r.signed.some((x) => x.kind === 'takeBack') || r.finalChain.length < 3).toBe(true)
          expect(r.union.equivocations().length).toBeGreaterThanOrEqual(
            r.signed.filter((x) => x.kind === 'takeBack').length,
          )
        }),
        opts,
      )
    },
    LONG,
  )

  it(
    "AC-NET-27: a split with a majority side never undoes that side's real moves, and play resumes as one game",
    async () => {
      await fc.assert(
        fc.property(majoritySplitScenario, (s) => {
          const r = runSim(s)
          expect([...convergence(r), ...majorityMovesKept(s, r), ...progressAfterHeal(s, r)]).toEqual([])
        }),
        opts,
      )
    },
    LONG,
  )

  it(
    'AC-NET-27: the same holds when games end during the split',
    async () => {
      let endedInSplit = 0
      await fc.assert(
        fc.property(shortGameSplitScenario, (s) => {
          const r = runSim(s)
          const overAt = (label: string) =>
            r.snapshots.get(label)!.some((chain) => r.union.node(chain.at(-1)!)?.state.result !== undefined)
          if (overAt('heal:0') && !overAt('split:0')) endedInSplit++
          expect([...convergence(r), ...majorityMovesKept(s, r), ...progressAfterHeal(s, r)]).toEqual([])
        }),
        opts,
      )
      if (runs >= 12) expect(endedInSplit).toBeGreaterThan(0)
    },
    LONG,
  )

  it(
    'AC-NET-28: a split with no majority anywhere passes no votes, and play resumes as one game',
    async () => {
      await fc.assert(
        fc.property(noMajoritySplitScenario, (s) => {
          const r = runSim(s)
          expect([...convergence(r), ...noVotesWhileSplit(s, r), ...progressAfterHeal(s, r)]).toEqual([])
        }),
        opts,
      )
    },
    LONG,
  )

  it(
    'AC-NET-29: anything goes (loss, long delays, splits, wiped peers, take-backs): peers holding the same events agree',
    async () => {
      await fc.assert(
        fc.property(chaosScenario, (s) => {
          expect(convergence(runSim(s))).toEqual([])
        }),
        { ...opts, numRuns: runs * 2 },
      )
    },
    LONG,
  )
})
