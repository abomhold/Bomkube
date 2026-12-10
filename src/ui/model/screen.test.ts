// Acceptance criteria 1 and 7 in docs/ui.md, "Phones: landscape only".
import { describe, expect, it } from 'vitest'
import { screenMode } from './screen'

describe('screenMode', () => {
  it('asks portrait phones to rotate (criterion 1)', () => {
    expect(screenMode(390, 844)).toBe('rotate')
    expect(screenMode(768, 1023)).toBe('rotate')
  })

  it('uses the phone layout in landscape below 1024 px', () => {
    expect(screenMode(844, 390)).toBe('phone')
    expect(screenMode(1023, 700)).toBe('phone')
    expect(screenMode(600, 600)).toBe('phone')
  })

  it('leaves wide screens alone, whatever the orientation (criterion 7)', () => {
    expect(screenMode(1440, 900)).toBe('wide')
    expect(screenMode(1024, 1366)).toBe('wide')
  })
})
