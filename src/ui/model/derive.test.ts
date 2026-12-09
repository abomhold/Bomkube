import { describe, expect, it } from 'vitest'
import { mockRules } from '../mock/rules'
import { findScenario } from '../mock/scenarios'
import { applyDraft, startArrangement } from './arrangement'
import { derive } from './derive'

describe('derive', () => {
  const sc = findScenario('mockup')
  const snap = sc.snapshot(0)

  it('shows the mockup: a 27-point run placed, short of the 30 opening', () => {
    const arr = applyDraft(startArrangement(snap.table, snap.rack), sc.draft!)
    const d = derive(snap, arr, mockRules)
    expect(d.yourTurn).toBe(true)
    expect(d.opened).toBe(false)
    expect(d.sets.map((s) => s.check.kind)).toEqual(['run', 'group', 'run', 'group', 'run', 'run'])
    expect(d.sets.at(-1)).toMatchObject({ changed: true, check: { points: 27 } })
    expect(d.thisTurn).toBe(27)
    expect(d.play).toEqual({ ok: false, code: 'opening-points', reason: 'Opening needs 30 points' })
    expect(d.placed.size).toBe(3)
  })

  it('says why Done is off when it is not your turn', () => {
    const mail = findScenario('mail').snapshot(0)
    const d = derive(mail, startArrangement(mail.table, mail.rack), mockRules)
    expect(d.play).toEqual({ ok: false, code: 'not-your-turn', reason: 'Not your turn' })
    expect(d.dirty).toBe(false)
  })
})
