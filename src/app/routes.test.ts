import { describe, expect, it } from 'vitest'
import { formatRoomLink } from '../net/room/room'
import { parseRoute, routeHash } from './routes'

describe('routes', () => {
  it.each([
    ['', { page: 'play', game: false }],
    ['#play', { page: 'play', game: false }],
    ['#play/game', { page: 'play', game: true }],
    ['#game', { page: 'game', scenario: 'mockup' }],
    ['#kit', { page: 'kit' }],
    ['#/kit', { page: 'kit' }],
    ['#game/ten', { page: 'game', scenario: 'ten' }],
    ['#home', { page: 'home' }],
    ['#lobby', { page: 'lobby', guest: false, early: false }],
    ['#lobby/guest', { page: 'lobby', guest: true, early: false }],
    ['#lobby/early', { page: 'lobby', guest: false, early: true }],
    ['#online', { page: 'online' }],
    ['#join/elsewhere', { page: 'join', screen: 'elsewhere' }],
    ['#join/pass-back', { page: 'join', screen: 'pass-back' }],
    ['#join/let-in', { page: 'join', screen: 'let-in' }],
    ['#join/nonsense', { page: 'join', screen: 'ask' }],
  ])('AC-DEMO-14 and the other routes: %s', (hash, route) => expect(parseRoute(hash)).toEqual(route))

  it('round-trips', () => {
    for (const h of [
      '#play',
      '#play/game',
      '#kit',
      '#game/mail',
      '#join/joining',
      '#home',
      '#lobby',
      '#lobby/guest',
      '#lobby/early',
      '#online',
    ])
      expect(routeHash(parseRoute(h))).toBe(h)
  })

  it('opens a room link, with its request or welcome step, and keeps the link as it was', () => {
    const room = { secret: new Uint8Array(16).fill(3), creator: 'ab'.repeat(32) }
    for (const step of [
      undefined,
      { kind: 'request', code: 'abc', name: 'Sam' },
      { kind: 'welcome', code: 'xyz' },
    ] as const) {
      const hash = `#${formatRoomLink(room, step)}`
      const r = parseRoute(hash)
      expect(r.page).toBe('room')
      if (r.page !== 'room') continue
      expect(r.room.creator).toBe(room.creator)
      expect(r.step).toEqual(step)
      expect(routeHash(r)).toBe(hash)
    }
  })

  it('treats a malformed room link as the mockup rather than a room', () => {
    expect(parseRoute('#r/nope')).toEqual({ page: 'game', scenario: 'mockup' })
  })
})
