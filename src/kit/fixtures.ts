// Fake data for the kit page. Plain values: change them to see a state.

import type { ScoreRowView } from '../ui/components/Scoreboard'
import type { Deck } from '../ui/contract'
import type { HistoryRow } from '../ui/model/scoreboard'
import { explainLine } from '../ui/model/scoreboard'
import { type ColourName, jokerId, tileFace, tileId } from '../ui/model/tiles'

export const deck4: Deck = { colours: 4, maxValue: 13, copies: 2, jokers: 2 }
export const deck6: Deck = { colours: 6, maxValue: 13, copies: 2, jokers: 4 }

export const face = (colour: ColourName, value: number, d: Deck = deck4) => tileFace(d, tileId(d, colour, value))
export const joker = (d: Deck = deck4) => tileFace(d, jokerId(d))
export const run = (colour: ColourName, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => face(colour, from + i))

const NAMES = ['You', 'Maya', 'Jordan', 'Sam', 'Priya', 'Leo', 'Ana', 'Kofi', 'Mei', 'Tom']
const STATUS: ScoreRowView['status'][] = [
  null,
  null,
  null,
  { icon: 'locked', label: 'Not opened yet' },
  { icon: 'away', label: 'Away' },
  null,
  { icon: 'offline', label: 'Last seen 3 h ago' },
  { icon: 'left', label: 'Left the game' },
]

export function rows(count: number, current = 0): ScoreRowView[] {
  const order = Array.from({ length: count }, (_, i) => (current + i) % count)
  const TILES = [14, 9, 11, 16, 7, 12, 3, 18, 8, 10]
  const POINTS = [33, 42, 39, 0, 51, 27, 88, 12, 40, 30]
  const fewest = Math.min(...order.filter((seat) => seat !== 7).map((seat) => TILES[seat]!))
  return order.map((seat) => {
    const tiles = TILES[seat]!
    const points = POINTS[seat]!
    const status: ScoreRowView['status'] =
      seat === current
        ? { icon: 'turn', label: 'Thinking' }
        : seat === (current + 1) % count
          ? { icon: 'next', label: 'Up next' }
          : (STATUS[seat] ?? (tiles === fewest ? { icon: 'leading', label: 'Fewest tiles' } : null))
    return {
      seat,
      name: NAMES[seat]!,
      you: seat === 0,
      current: seat === current,
      active: seat !== 7,
      status,
      tiles,
      points,
      explain: explainLine(status?.label ?? null, tiles, points),
    }
  })
}

/** History rows: one of each action, a conflict, and the latest not settled yet. */
export const historyFixture: Array<HistoryRow & { name: string }> = [
  {
    turnNo: 10,
    seat: 2,
    name: 'Jordan',
    icon: 'played',
    label: 'Jordan played 4 tiles',
    tiles: -4,
    points: 18,
    settled: true,
    conflict: false,
  },
  {
    turnNo: 11,
    seat: 3,
    name: 'Sam',
    icon: 'drew',
    label: 'Sam drew',
    tiles: 1,
    points: null,
    settled: true,
    conflict: false,
  },
  {
    turnNo: 12,
    seat: 1,
    name: 'Maya',
    icon: 'skipped',
    label: 'Maya was skipped',
    tiles: null,
    points: null,
    settled: true,
    conflict: false,
  },
  {
    turnNo: 13,
    seat: 2,
    name: 'Jordan',
    icon: 'played',
    label: 'Jordan played 2 tiles',
    tiles: -2,
    points: 7,
    settled: true,
    conflict: true,
  },
  {
    turnNo: 14,
    seat: 3,
    name: 'Sam',
    icon: 'passed',
    label: 'Sam passed',
    tiles: null,
    points: null,
    settled: true,
    conflict: false,
  },
  {
    turnNo: 15,
    seat: 0,
    name: 'You',
    icon: 'opened',
    label: 'You opened with 3 tiles (33)',
    tiles: -3,
    points: 33,
    settled: false,
    conflict: false,
  },
]
