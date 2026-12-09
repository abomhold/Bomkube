// Hash routes for play.html. No router library: the URL fragment is all there is (docs/stack.md).
//
//   #kit                 the kit page
//   #game/<scenario>     a demo game from src/ui/mock/scenarios.ts (default: mockup)
//   #join/<screen>       one joining screen with fake data

export type Route = { page: 'kit' } | { page: 'game'; scenario: string } | { page: 'join'; screen: string }

export const JOIN_SCREENS = [
  'ask',
  'waiting',
  'expired',
  'let-in',
  'connected',
  'joining',
  'failed',
  'rejoin',
  'let-back-in',
] as const

export function parseRoute(hash: string): Route {
  const [page = '', arg = ''] = hash.replace(/^#\/?/, '').split('/')
  if (page === 'kit') return { page: 'kit' }
  if (page === 'join') return { page: 'join', screen: (JOIN_SCREENS as readonly string[]).includes(arg) ? arg : 'ask' }
  return { page: 'game', scenario: arg || 'mockup' }
}

export function routeHash(r: Route): string {
  if (r.page === 'kit') return '#kit'
  if (r.page === 'join') return `#join/${r.screen}`
  return `#game/${r.scenario}`
}
