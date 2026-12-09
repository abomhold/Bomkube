import { describe, expect, it } from 'vitest'
import { deviceName, inAppName } from './device'
import { clock, fmtDur } from './format'

describe('fmtDur', () => {
  it.each([
    [250, '250 ms'],
    [1500, '1.5 s'],
    [90_000, '1 min 30 s'],
    [Number.NaN, '?'],
  ])('%s ms → %s', (ms, text) => expect(fmtDur(ms)).toBe(text))
})

describe('clock', () => {
  it('shows minutes and seconds', () => expect(clock(125_400)).toBe('2:05'))
  it('never goes negative', () => expect(clock(-5)).toBe('0:00'))
})

describe('device detection', () => {
  const iphoneInstagram =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0'
  const androidChrome =
    'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'

  it('spots in-app browsers', () => {
    expect(inAppName(iphoneInstagram)).toBe('Instagram')
    expect(inAppName(androidChrome)).toBeUndefined()
  })

  it('names the OS and browser', () => {
    expect(deviceName(androidChrome, 5)).toBe('Android, Chrome 140')
    expect(deviceName(iphoneInstagram, 5)).toContain('in Instagram')
  })
})
