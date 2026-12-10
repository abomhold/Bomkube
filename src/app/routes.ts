// Hash routes for play.html. No router library: the URL fragment is all there is (docs/stack.md).
//
//   (none), #play        set up a local game (docs/demo.md)
//   #play/game           the local game in progress
//   #kit                 the kit page
//   #game/<scenario>     a demo game from src/ui/mock/scenarios.ts (no name: mockup)
//   #join/<screen>       one joining screen with fake data
//   #home                name, Create room, recent rooms
//   #lobby, #lobby/guest the lobby as the room's creator, or as someone who joined

export type Route =
  | { page: 'play'; game: boolean }
  | { page: 'kit' }
  | { page: 'home' }
  | { page: 'lobby'; guest: boolean }
  | { page: 'game'; scenario: string }
  | { page: 'join'; screen: string }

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
  if (page === '' || page === 'play') return { page: 'play', game: arg === 'game' }
  if (page === 'kit') return { page: 'kit' }
  if (page === 'home') return { page: 'home' }
  if (page === 'lobby') return { page: 'lobby', guest: arg === 'guest' }
  if (page === 'join') return { page: 'join', screen: (JOIN_SCREENS as readonly string[]).includes(arg) ? arg : 'ask' }
  return { page: 'game', scenario: arg || 'mockup' }
}

export function routeHash(r: Route): string {
  if (r.page === 'play') return r.game ? '#play/game' : '#play'
  if (r.page === 'kit') return '#kit'
  if (r.page === 'home') return '#home'
  if (r.page === 'lobby') return r.guest ? '#lobby/guest' : '#lobby'
  if (r.page === 'join') return `#join/${r.screen}`
  return `#game/${r.scenario}`
}
