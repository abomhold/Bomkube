// The UI's instant checks, answered by the engine itself, so the screen and the engine can't disagree.
// See docs/demo.md ("Playing").

import { type Config, canonicalSet, type ErrorCode, readRun, validatePlay } from '../engine'
import type { PlayCheck, PlayProblem, Rules, SetCheck } from '../ui/contract'

const PROBLEMS: Partial<Record<ErrorCode, { code: PlayProblem; reason: string }>> = {
  'nothing-played': { code: 'no-tiles', reason: 'Place at least one tile' },
  'invalid-set': { code: 'invalid-sets', reason: 'Fix the sets marked red' },
  'opening-touches-table': { code: 'opening-table', reason: "You can't use table tiles until you've opened" },
  'joker-not-replaced': { code: 'invalid-sets', reason: 'Replace the joker with the tile it stands for' },
  'joker-not-reused': { code: 'invalid-sets', reason: 'A joker you take must be played this turn' },
}

/** Rules for one game. The deck the UI passes is the same tile set as `config`, so `config` is what's used. */
export function engineRules(config: Config): Rules {
  return {
    checkSet(_deck, tiles): SetCheck {
      const set = canonicalSet(config, tiles)
      if (!set) return { kind: 'invalid', points: 0 }
      return { kind: readRun(config, set.tiles) ? 'run' : 'group', points: set.points }
    },

    checkPlay({ oldTable, newTable, opened, openingPoints }): PlayCheck {
      const before = new Set(oldTable.flat())
      // Whatever is new on the table came from the rack: the arrangement only lets rack tiles on.
      const rack = newTable.flat().filter((id) => !before.has(id))
      const checked = validatePlay({ config: { ...config, openingPoints }, table: oldTable, rack, opened }, newTable)
      if (checked.ok) return { ok: true }
      if (checked.error.code === 'opening-too-low') {
        return { ok: false, code: 'opening-points', reason: `Opening needs ${openingPoints} points` }
      }
      const known = PROBLEMS[checked.error.code]
      return { ok: false, ...(known ?? { code: 'invalid-sets' as const, reason: checked.error.message }) }
    },
  }
}
