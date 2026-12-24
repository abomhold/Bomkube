// AC-UI-1 and AC-UI-11 in docs/ui.md, "Phones: landscape only".
import { describe, expect, it } from 'vitest'
import { screenMode } from './screen'

describe('screenMode', () => {
  it('AC-UI-1: asks portrait phones to rotate', () => {
    expect(screenMode(390, 844)).toBe('rotate')
    expect(screenMode(768, 1023)).toBe('rotate')
  })

  it('uses the phone layout in landscape below 1024 px', () => {
    expect(screenMode(844, 390)).toBe('phone')
    expect(screenMode(1023, 700)).toBe('phone')
    expect(screenMode(600, 600)).toBe('phone')
  })

  it('AC-UI-11: leaves wide screens alone, whatever the orientation', () => {
    expect(screenMode(1440, 900)).toBe('wide')
    expect(screenMode(1024, 1366)).toBe('wide')
  })
})
