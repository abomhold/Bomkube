// Fake games for the demo screen and the kit page. Deterministic: everything is derived
// from `now`, which the caller passes in.

import type { ChatMessage, Deck, GameSnapshot, HistoryEntry, PlayerInfo, Seat, TileId } from '../contract'
import { type ColourName, jokerId, tileId } from '../model/tiles'

export interface Scenario {
  id: string
  title: string
  snapshot: (now: number) => GameSnapshot
  /** Sets the player has started building this turn, from their rack (shown with a gold outline). */
  draft?: TileId[][]
  /** Rack tile to show as selected. */
  selected?: TileId
}

const standard: Deck = { colours: 4, maxValue: 13, copies: 2, jokers: 2 }
const NAMES = ['You', 'Maya', 'Jordan', 'Sam', 'Priya', 'Leo', 'Ana', 'Kofi', 'Mei', 'Tom']
const MIN = 60_000

const t = (deck: Deck, colour: ColourName, value: number, copy = 0) => tileId(deck, colour, value, copy)
const run = (deck: Deck, colour: ColourName, from: number, to: number, copy = 0) =>
  Array.from({ length: to - from + 1 }, (_, i) => t(deck, colour, from + i, copy))

function players(count: number, tileCounts: number[], extra: Partial<Record<Seat, Partial<PlayerInfo>>> = {}) {
  return Array.from({ length: count }, (_, seat) => ({
    seat,
    name: NAMES[seat]!,
    tileCount: tileCounts[seat] ?? 14,
    opened: true,
    presence: { kind: 'online' as const },
    active: true,
    ...extra[seat],
  }))
}

function chat(now: number, lines: Array<[Seat, string]>): ChatMessage[] {
  return lines.map(([seat, text], i) => ({ id: `c${i}`, seat, text, at: now - (lines.length - i) * MIN }))
}

function history(entries: Array<[Seat, HistoryEntry['action']]>, table: TileId[][]): HistoryEntry[] {
  return entries.map(([seat, action], i) => ({
    turnNo: i + 1,
    seat,
    action,
    settled: i < entries.length - 1,
    conflict: false,
    table: table.slice(0, Math.max(1, Math.round(((i + 1) / entries.length) * table.length))),
  }))
}

// The mockup (docs/mockup/game-table.png): 4 players, your turn, live pace.
const mockupTable = [
  run(standard, 'red', 9, 11),
  [t(standard, 'blue', 7), t(standard, 'orange', 7), t(standard, 'black', 7)],
  [t(standard, 'black', 3), t(standard, 'black', 4), jokerId(standard), t(standard, 'black', 6)],
  [t(standard, 'blue', 12), t(standard, 'red', 12), t(standard, 'orange', 12), t(standard, 'black', 12)],
  run(standard, 'orange', 1, 5),
]
const mockupDraft = [run(standard, 'blue', 8, 10)]
const mockupRack = [
  t(standard, 'blue', 2),
  t(standard, 'red', 2),
  t(standard, 'blue', 4),
  t(standard, 'blue', 5),
  t(standard, 'red', 5),
  t(standard, 'orange', 6),
  t(standard, 'orange', 8),
  t(standard, 'black', 8),
  t(standard, 'orange', 9),
  t(standard, 'blue', 11),
  t(standard, 'black', 13),
  t(standard, 'red', 13),
  jokerId(standard, 1),
  t(standard, 'black', 1),
  ...mockupDraft[0]!,
]

function mockup(now: number): GameSnapshot {
  return {
    deck: standard,
    roomSecret: 'demo-room-secret-1',
    you: 0,
    order: [0, 1, 2, 3],
    players: players(4, [17, 9, 11, 16], { 0: { opened: false }, 3: { opened: false } }),
    turn: { seat: 0, deadline: now + 102_000, startedAt: now - 18_000, seen: true },
    pace: 'live',
    table: mockupTable,
    rack: mockupRack,
    poolCount: 48,
    openingPoints: 30,
    sync: { state: 'synced', peers: ['Maya', 'Jordan', 'Sam'].map((name) => ({ name, state: 'connected' })) },
    sending: false,
    notices: [],
    history: history(
      [
        [1, { kind: 'opened', tiles: 3, points: 30 }],
        [2, { kind: 'opened', tiles: 3, points: 21 }],
        [3, { kind: 'drew' }],
        [0, { kind: 'drew' }],
        [1, { kind: 'played', tiles: 4, points: 12 }],
        [2, { kind: 'played', tiles: 4, points: 18 }],
        [3, { kind: 'drew' }],
      ],
      mockupTable,
    ),
    chat: chat(now, [
      [1, 'that 12s group was rude'],
      [2, 'someone free the joker please'],
      [3, 'drawing again... 16 tiles lol'],
      [1, 'GG incoming'],
    ]),
    result: null,
  }
}

// Ten players, a full table, Maya's time is up and a skip vote is running.
const big: Deck = { colours: 4, maxValue: 13, copies: 5, jokers: 8 }
const colours: ColourName[] = ['blue', 'orange', 'red', 'black']
const bigTable = [0, 1, 2, 3, 4].flatMap((copy) =>
  colours.flatMap((c, i) => [run(big, c, 1 + ((i + copy) % 3), 4 + ((i + copy) % 3), copy), run(big, c, 8, 11, copy)]),
)

function ten(now: number): GameSnapshot {
  const ps = players(10, [12, 3, 9, 15, 7, 11, 2, 18, 8, 10], {
    4: { presence: { kind: 'away' } },
    7: { presence: { kind: 'offline', lastSeen: now - 3 * 60 * MIN } },
  })
  return {
    ...mockup(now),
    deck: big,
    roomSecret: 'demo-room-secret-10',
    order: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    players: ps,
    turn: { seat: 1, deadline: now - 4_000, startedAt: now - 124_000, seen: true },
    table: bigTable,
    rack: [
      t(big, 'red', 12),
      t(big, 'red', 13),
      t(big, 'blue', 7, 1),
      t(big, 'orange', 7, 1),
      t(big, 'black', 7, 1),
      jokerId(big, 5),
      t(big, 'black', 12, 3),
      t(big, 'black', 13, 3),
      t(big, 'red', 7, 4),
    ],
    poolCount: 61,
    sync: {
      state: 'syncing',
      peers: NAMES.slice(1).map((name, i) => ({ name, state: i === 6 ? 'lost' : 'connected' })),
    },
    notices: [{ id: 'vote-1', kind: 'skip-vote', seat: 1, yes: 3, needed: 6, of: 9, myVote: null }],
    history: history(
      ps
        .slice(2)
        .map((p, i) => [
          p.seat,
          i % 3 === 0 ? { kind: 'drew' } : { kind: 'played', tiles: 2 + (i % 3), points: 9 + i },
        ]),
      bigTable,
    ),
    chat: chat(now, [
      [6, 'two tiles left 👀'],
      [3, 'Maya wake up'],
    ]),
  }
}

// Playing by mail: no timer, Sam has had the turn for two hours, and we're offline.
function mail(now: number): GameSnapshot {
  const m = mockup(now)
  return {
    ...m,
    roomSecret: 'demo-room-secret-mail',
    pace: 'mail',
    players: players(4, [14, 9, 11, 16], {
      1: { presence: { kind: 'offline', lastSeen: now - 5 * 60 * MIN } },
      3: { presence: { kind: 'offline', lastSeen: now - 2 * 60 * MIN }, opened: false },
    }),
    turn: { seat: 3, deadline: null, startedAt: now - 2 * 60 * MIN, seen: false },
    rack: mockupRack.slice(0, 14),
    sync: {
      state: 'offline',
      peers: [
        { name: 'Maya', state: 'lost' },
        { name: 'Jordan', state: 'lost' },
        { name: 'Sam', state: 'lost' },
      ],
    },
    notices: [{ id: 'skipped-1', kind: 'you-were-skipped', drew: 1 }],
    history: m.history.map((e, i) => (i === 4 ? { ...e, conflict: true } : e)),
  }
}

// Six colours, six players: the per-colour markers matter most here.
const six: Deck = { colours: 6, maxValue: 13, copies: 2, jokers: 4 }
function sixColour(now: number): GameSnapshot {
  const all: ColourName[] = ['blue', 'orange', 'red', 'black', 'green', 'purple']
  return {
    ...mockup(now),
    deck: six,
    roomSecret: 'demo-room-secret-6',
    order: [0, 1, 2, 3, 4, 5],
    players: players(6, [14, 12, 10, 8, 13, 9]),
    turn: { seat: 2, deadline: now + 40_000, startedAt: now - 80_000, seen: true },
    table: [all.map((c) => t(six, c, 9)), run(six, 'green', 3, 7), run(six, 'purple', 10, 13)],
    rack: all.flatMap((c, i) => [t(six, c, 1 + i * 2, 1), t(six, c, 2 + i * 2, 1)]).concat(jokerId(six, 2)),
    notices: [{ id: 'hist-1', kind: 'history-changed' }],
  }
}

// The game is over: Maya went out.
function over(now: number): GameSnapshot {
  const m = mockup(now)
  return {
    ...m,
    players: players(4, [12, 0, 16, 5]),
    turn: { seat: 1, deadline: null, startedAt: now - MIN, seen: true },
    result: { reason: 'out', winner: 1, scores: [-12, 57, -40, -5] },
  }
}

// An online game is over: Sam is in for another, and it waits for the rest (ui.md, "Playing again").
function overOnline(now: number): GameSnapshot {
  return {
    ...over(now),
    rematch: {
      in: true,
      inNames: ['Sam', 'You'],
      waitingFor: ['Maya', 'Jordan'],
      notConnected: ['Jordan'],
      startWith: 2,
    },
  }
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'mockup',
    title: 'Your turn, 4 players (the mockup)',
    snapshot: mockup,
    draft: mockupDraft,
    selected: t(standard, 'orange', 8),
  },
  { id: 'ten', title: '10 players, skip vote', snapshot: ten },
  { id: 'mail', title: 'By mail, offline, waiting for Sam', snapshot: mail },
  { id: 'six', title: 'Six colours, history changed', snapshot: sixColour },
  { id: 'over', title: 'Game over, Maya wins', snapshot: over },
  { id: 'over-online', title: 'Game over online, Play again', snapshot: overOnline },
]

export function findScenario(id: string | undefined): Scenario {
  return SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0]!
}
