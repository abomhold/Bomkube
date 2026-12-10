// docs/ui.md, "Scoreboard and history table".
import { describe, expect, it } from 'vitest'
import type { HistoryEntry, PlayerInfo, Turn } from '../contract'
import { mockRules } from '../mock/rules'
import { findScenario } from '../mock/scenarios'
import { explainLine, fewestTiles, historyRow, movePoints, playerPoints, statusIcon } from './scoreboard'
import { tileId } from './tiles'

const now = 1_000_000_000
const turn: Turn = { seat: 0, deadline: null, startedAt: now, seen: true }
const player = (seat: number, extra: Partial<PlayerInfo> = {}): PlayerInfo => ({
  seat,
  name: `P${seat}`,
  tileCount: 14,
  opened: true,
  presence: { kind: 'online' },
  active: true,
  ...extra,
})
const entry = (seat: number, action: HistoryEntry['action'], turnNo = 1): HistoryEntry => ({
  turnNo,
  seat,
  action,
  settled: true,
  conflict: false,
  table: [],
})

describe('movePoints (points definition)', () => {
  const deck = findScenario('mockup').snapshot(0).deck
  const run = [8, 9, 10].map((v) => tileId(deck, 'blue', v))
  it('is the table total after minus before', () => {
    expect(movePoints(deck, mockRules, [], [run])).toBe(27)
    expect(movePoints(deck, mockRules, [run], [[...run, tileId(deck, 'blue', 11)]])).toBe(11)
  })
})

describe('playerPoints (criterion 3)', () => {
  it('sums each player’s moves; draws and skips score 0', () => {
    const points = playerPoints([
      entry(1, { kind: 'opened', tiles: 3, points: 30 }),
      entry(2, { kind: 'drew' }),
      entry(1, { kind: 'played', tiles: 2, points: 15 }),
      entry(3, { kind: 'skipped' }),
    ])
    expect(points.get(1)).toBe(45)
    expect(points.get(2) ?? 0).toBe(0)
    expect(points.get(3) ?? 0).toBe(0)
  })
})

describe('statusIcon (criterion 2)', () => {
  it('shows the turn with the right words', () => {
    expect(statusIcon(player(0), turn, 1, now)).toEqual({ icon: 'turn', label: 'Thinking' })
    expect(statusIcon(player(0), { ...turn, seen: false }, 1, now)).toEqual({
      icon: 'turn',
      label: "Hasn't seen it yet",
    })
  })
  it('shows unusual states', () => {
    expect(statusIcon(player(1), turn, 1, now)).toEqual({ icon: 'next', label: 'Up next' })
    expect(statusIcon(player(2, { opened: false }), turn, 1, now)).toEqual({ icon: 'locked', label: 'Not opened yet' })
    expect(statusIcon(player(2, { presence: { kind: 'away' } }), turn, 1, now)).toEqual({ icon: 'away', label: 'Away' })
    expect(
      statusIcon(player(2, { presence: { kind: 'offline', lastSeen: now - 3 * 3_600_000 } }), turn, 1, now),
    ).toEqual({
      icon: 'offline',
      label: 'Last seen 3 h ago',
    })
    expect(statusIcon(player(2, { active: false }), turn, 1, now)).toEqual({ icon: 'left', label: 'Left the game' })
  })
  it('has no icon for an ordinary waiting player', () => {
    expect(statusIcon(player(2), turn, 1, now)).toBeNull()
  })
})

describe('historyRow (criteria 5 and 6)', () => {
  it('turns a play into icon, tile change and points', () => {
    expect(historyRow(entry(1, { kind: 'played', tiles: 3, points: 27 }, 5), 'Maya')).toEqual({
      turnNo: 5,
      seat: 1,
      icon: 'played',
      label: 'Maya played 3 tiles',
      tiles: -3,
      points: 27,
      settled: true,
      conflict: false,
    })
  })
  it('shows a draw as +1 tile and no points', () => {
    expect(historyRow(entry(2, { kind: 'drew' }), 'Sam')).toMatchObject({ icon: 'drew', tiles: 1, points: null })
  })
  it('has an icon for every action', () => {
    const kinds = ['played', 'opened', 'drew', 'passed', 'skipped', 'dropped'] as const
    const icons = kinds.map(
      (kind) =>
        historyRow(entry(0, kind === 'played' || kind === 'opened' ? { kind, tiles: 1, points: 1 } : { kind }), 'P')
          .icon,
    )
    expect(new Set(icons).size).toBe(kinds.length)
  })
})

describe('design pass 2: scoreboard', () => {
  it('finds the active players with the fewest tiles (criterion 2)', () => {
    const ps = [
      player(0, { tileCount: 9 }),
      player(1, { tileCount: 3 }),
      player(2, { tileCount: 3 }),
      player(3, { tileCount: 1, active: false }),
    ]
    expect(fewestTiles(ps)).toEqual(new Set([1, 2]))
    // Level: nobody is ahead (the start of every game).
    expect(fewestTiles([player(0, { tileCount: 14 }), player(1, { tileCount: 14 })])).toEqual(new Set())
  })
  it('gives the leader a crown only when there is nothing else to say', () => {
    expect(statusIcon(player(2), turn, 1, now, true)).toEqual({ icon: 'leading', label: 'Fewest tiles' })
    expect(statusIcon(player(0), turn, 1, now, true)).toEqual({ icon: 'turn', label: 'Thinking' })
    expect(statusIcon(player(2), turn, 1, now, false)).toBeNull()
  })
  it('explains a row in words (criterion 1)', () => {
    expect(explainLine('Not opened yet', 16, 0)).toBe('Not opened yet · 16 tiles left · 0 points played')
    expect(explainLine(null, 1, 42)).toBe('1 tile left · 42 points played')
  })
})
