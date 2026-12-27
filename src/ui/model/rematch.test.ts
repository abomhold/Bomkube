import { describe, expect, it } from 'vitest'
import { rematchLine } from './rematch'

const r = (inNames: string[], waitingFor: string[], notConnected: string[] = []) => ({
  in: inNames.includes('Maya'),
  inNames,
  waitingFor,
  notConnected,
  startWith: null,
})

describe('the Play again line', () => {
  it('AC-UI-45: names who is in, who it is waiting for, and who is not connected', () => {
    expect(rematchLine(r(['Maya', 'Sam'], ['Ana']))).toBe('Maya and Sam are in · waiting for Ana')
    expect(rematchLine(r(['Maya', 'Sam'], ['Ana'], ['Ana']))).toBe("Maya and Sam are in · Ana isn't connected")
    expect(rematchLine(r(['Sam'], ['Maya', 'Ana', 'Leo'], ['Ana', 'Leo']))).toBe(
      "Sam is in · waiting for Maya · Ana and Leo aren't connected",
    )
    expect(rematchLine(r([], ['Maya', 'Sam', 'Ana']))).toBe('Waiting for Maya, Sam and Ana')
    expect(rematchLine(r(['Maya', 'Sam', 'Ana'], []))).toBe('Maya, Sam and Ana are in')
  })
})
