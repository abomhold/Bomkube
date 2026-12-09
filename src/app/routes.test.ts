import { describe, expect, it } from 'vitest'
import { parseRoute, routeHash } from './routes'

describe('routes', () => {
  it.each([
    ['', { page: 'game', scenario: 'mockup' }],
    ['#kit', { page: 'kit' }],
    ['#/kit', { page: 'kit' }],
    ['#game/ten', { page: 'game', scenario: 'ten' }],
    ['#join/let-in', { page: 'join', screen: 'let-in' }],
    ['#join/nonsense', { page: 'join', screen: 'ask' }],
  ])('%s', (hash, route) => expect(parseRoute(hash)).toEqual(route))

  it('round-trips', () => {
    for (const h of ['#kit', '#game/mail', '#join/joining']) expect(routeHash(parseRoute(h))).toBe(h)
  })
})
