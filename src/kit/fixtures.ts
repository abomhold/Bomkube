// Fake data for the kit page. Plain values: change them to see a state.

import type { PlayerRowView } from '../ui/components/PlayersList'
import type { Deck } from '../ui/contract'
import { type ColourName, jokerId, tileFace, tileId } from '../ui/model/tiles'

export const deck4: Deck = { colours: 4, maxValue: 13, copies: 2, jokers: 2 }
export const deck6: Deck = { colours: 6, maxValue: 13, copies: 2, jokers: 4 }

export const face = (colour: ColourName, value: number, d: Deck = deck4) => tileFace(d, tileId(d, colour, value))
export const joker = (d: Deck = deck4) => tileFace(d, jokerId(d))
export const run = (colour: ColourName, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => face(colour, from + i))

const NAMES = ['You', 'Maya', 'Jordan', 'Sam', 'Priya', 'Leo', 'Ana', 'Kofi', 'Mei', 'Tom']
const STATUS = ['Thinking', 'Waiting', 'Waiting', 'Not opened yet', 'Away', 'Waiting', 'Last seen 3 h ago']

export function rows(count: number, current = 0): PlayerRowView[] {
  return Array.from({ length: count }, (_, seat) => ({
    seat,
    name: NAMES[seat]!,
    status: seat === current ? 'Thinking' : (STATUS[seat % STATUS.length] ?? 'Waiting'),
    tiles: [14, 9, 11, 16, 7, 12, 3, 18, 8, 10][seat]!,
    current: seat === current,
    next: seat === (current + 1) % count,
    you: seat === 0,
    presence: seat === 4 ? 'away' : seat === 6 ? 'offline' : 'online',
    active: true,
  }))
}
