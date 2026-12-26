// Not a pass/fail test: measures how often moves that looked settled were
// undone, per regime, for the design report. Run with:
//   SIM_REPORT=1 SIM_RUNS=200 pnpm vitest run src/net/sim/report.test.ts
// fast-check is used only as a random scenario source here.

import * as fc from 'fast-check'
import { it } from 'vitest'
import { type UndoStats, undoStats } from './checks'
import { chaosScenario, majoritySplitScenario, slowLinkScenario, timelyScenario } from './scenarios'
import { runSim, type Scenario } from './sim'

const runs = Number(process.env.SIM_RUNS ?? 50)

async function measure(name: string, arb: fc.Arbitrary<Scenario>): Promise<void> {
  const total: UndoStats & { games: number; moves: number } = {
    games: 0,
    moves: 0,
    undone: 0,
    undoneAfterNextBuilt: 0,
    undoneAfterMajorityBuilt: 0,
  }
  // fast-check 5 made sample async.
  for (const s of await fc.sample(arb, { numRuns: runs, seed: 7 })) {
    const r = runSim(s)
    const u = undoStats(r, s.players)
    total.games++
    total.moves += r.union.allNodes().filter((n) => n.kind === 'move').length
    total.undone += u.undone
    total.undoneAfterNextBuilt += u.undoneAfterNextBuilt
    total.undoneAfterMajorityBuilt += u.undoneAfterMajorityBuilt
  }
  console.log(name, JSON.stringify(total))
}

it.skipIf(!process.env.SIM_REPORT)(
  'report: undone moves per regime',
  async () => {
    await measure('timely', timelyScenario)
    await measure('majority split', majoritySplitScenario)
    await measure('slow links', slowLinkScenario)
    await measure('chaos', chaosScenario)
  },
  3_600_000,
)
