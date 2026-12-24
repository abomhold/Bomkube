// docs/ui.md, AC-UI-35 and AC-UI-36.
import { describe, expect, it } from 'vitest'
import { rankScores, reasonText } from './result'

const names = ['You', 'Maya', 'Jordan', 'Sam']

describe('rankScores', () => {
  it('AC-UI-36: orders by score, highest first, winner marked', () => {
    const rows = rankScores({ reason: 'out', winner: 1, scores: [-12, 57, -40, -5] }, (s) => names[s]!)
    expect(rows.map((r) => r.name)).toEqual(['Maya', 'Sam', 'You', 'Jordan'])
    expect(rows[0]).toEqual({ seat: 1, name: 'Maya', score: 57, text: '+57', winner: true })
    expect(rows[3]!.text).toBe('−40')
  })
  it('AC-UI-36: keeps seat order on ties and shows zero plainly', () => {
    const rows = rankScores({ reason: 'last-standing', winner: 2, scores: [0, 0, 0, 0] }, (s) => names[s]!)
    expect(rows.map((r) => r.seat)).toEqual([0, 1, 2, 3])
    expect(rows[0]!.text).toBe('0')
  })
})

describe('reasonText', () => {
  it('AC-UI-35: says why the game ended', () => {
    expect(reasonText('out', 'Maya')).toBe('Maya played their last tile')
    expect(reasonText('stalemate', 'Maya')).toBe('Nobody could move. Maya had the lowest rack')
    expect(reasonText('last-standing', 'Maya')).toBe('Everyone else left')
  })
})
