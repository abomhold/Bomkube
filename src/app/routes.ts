// Hash routes for play.html. No router library: the URL fragment is all there is (docs/stack.md).

import { formatRoomLink, parseRoomLink, type RoomRef, type Step } from '../net/room/room'
//
//   (none), #play        set up a local game (docs/demo.md)
//   #play/game           the local game in progress
//   #kit                 the kit page
//   #game/<scenario>     a demo game from src/ui/mock/scenarios.ts (no name: mockup)
//   #join/<screen>       one joining screen with fake data
//   #home                name, Create room, recent rooms
//   #lobby, #lobby/guest the lobby as the room's creator, or as someone who joined
//   #lobby/early         the lobby before games can start (the first online build, part 3)
//   #online              Home for real rooms: your name and Create room (docs/net.md, "The browser shell")
//   #r/<secret>/<creator>[/q/<code>[/<name>] | /w/<code>]   a real room, or a link into it

export type Route =
  | { page: 'play'; game: boolean }
  | { page: 'kit' }
  | { page: 'home' }
  | { page: 'lobby'; guest: boolean; early: boolean }
  | { page: 'online' }
  | { page: 'room'; room: RoomRef; step?: Step | undefined }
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
  'elsewhere',
  'pass-back',
] as const

export function parseRoute(hash: string): Route {
  const fragment = hash.replace(/^#\/?/, '')
  const [page = '', arg = ''] = fragment.split('/')
  if (page === 'r') {
    const link = parseRoomLink(fragment)
    if (link) return link.step ? { page: 'room', room: link.room, step: link.step } : { page: 'room', room: link.room }
    return { page: 'game', scenario: 'mockup' }
  }
  if (page === 'online') return { page: 'online' }
  if (page === '' || page === 'play') return { page: 'play', game: arg === 'game' }
  if (page === 'kit') return { page: 'kit' }
  if (page === 'home') return { page: 'home' }
  if (page === 'lobby') return { page: 'lobby', guest: arg === 'guest', early: arg === 'early' }
  if (page === 'join') return { page: 'join', screen: (JOIN_SCREENS as readonly string[]).includes(arg) ? arg : 'ask' }
  return { page: 'game', scenario: arg || 'mockup' }
}

export function routeHash(r: Route): string {
  if (r.page === 'play') return r.game ? '#play/game' : '#play'
  if (r.page === 'kit') return '#kit'
  if (r.page === 'home') return '#home'
  if (r.page === 'lobby') return r.guest ? '#lobby/guest' : r.early ? '#lobby/early' : '#lobby'
  if (r.page === 'online') return '#online'
  if (r.page === 'room') return `#${formatRoomLink(r.room, r.step)}`
  if (r.page === 'join') return `#join/${r.screen}`
  return `#game/${r.scenario}`
}
