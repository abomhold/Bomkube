// The scoreboard and history table (docs/ui.md, "Scoreboard and history table"). Pure.

import type { Deck, HistoryEntry, PlayerInfo, Rules, Seat, TileId, Turn } from '../contract'
import { historyLine, playerStatus } from './labels'

/** A move's points: the table's total after minus before, each set scored by `checkSet`. */
export function movePoints(deck: Deck, rules: Rules, before: TileId[][], after: TileId[][]): number {
  const total = (t: TileId[][]) => t.reduce((n, s) => n + rules.checkSet(deck, s).points, 0)
  return total(after) - total(before)
}

/** Points each player has put on the table this game. */
export function playerPoints(history: HistoryEntry[]): Map<Seat, number> {
  const out = new Map<Seat, number>()
  for (const e of history) {
    if (e.action.kind === 'played' || e.action.kind === 'opened')
      out.set(e.seat, (out.get(e.seat) ?? 0) + e.action.points)
  }
  return out
}

export type StatusIconKind = 'turn' | 'next' | 'locked' | 'away' | 'offline' | 'left' | 'leading'

/**
 * Seats of the players still in the game who hold the fewest tiles (more than one on a tie).
 * Empty when everyone is level: nobody is ahead.
 */
export function fewestTiles(players: PlayerInfo[]): Set<Seat> {
  const active = players.filter((p) => p.active)
  const min = Math.min(...active.map((p) => p.tileCount))
  const fewest = active.filter((p) => p.tileCount === min)
  return new Set(fewest.length === active.length ? [] : fewest.map((p) => p.seat))
}

/** A row spelled out, shown when the row is tapped: "Not opened yet · 16 tiles left · 0 points played". */
export function explainLine(status: string | null, tiles: number, points: number): string {
  const parts = [
    `${tiles} ${tiles === 1 ? 'tile' : 'tiles'} left`,
    `${points} ${points === 1 ? 'point' : 'points'} played`,
  ]
  return (status ? [status, ...parts] : parts).join(' · ')
}

/**
 * The status icon for a scoreboard row, or null for an ordinary waiting player. `leading` (fewest tiles) shows a
 * crown, but only when there is nothing more urgent to say about the player.
 */
export function statusIcon(
  p: PlayerInfo,
  turn: Turn,
  next: Seat,
  now: number,
  leading = false,
): { icon: StatusIconKind; label: string } | null {
  const words = playerStatus(p, turn, now)
  if (!p.active) return { icon: 'left', label: words ?? 'Left the game' }
  if (p.seat === turn.seat) return { icon: 'turn', label: words ?? 'Thinking' }
  if (p.presence.kind === 'offline') return { icon: 'offline', label: words ?? 'Offline' }
  if (p.presence.kind === 'away') return { icon: 'away', label: 'Away' }
  if (p.seat === next) return { icon: 'next', label: 'Up next' }
  if (!p.opened) return { icon: 'locked', label: 'Not opened yet' }
  if (leading) return { icon: 'leading', label: 'Fewest tiles' }
  return null
}

export type ActionIconKind = 'played' | 'opened' | 'drew' | 'passed' | 'skipped' | 'left'

export interface HistoryRow {
  turnNo: number
  seat: Seat
  icon: ActionIconKind
  /** The words, for the icon's label and tooltip. */
  label: string
  /** Change to the player's rack: −3 for 3 tiles played, +1 for a draw. Null when none. */
  tiles: number | null
  points: number | null
  settled: boolean
  conflict: boolean
}

export function historyRow(e: HistoryEntry, name: string): HistoryRow {
  const a = e.action
  const base = { turnNo: e.turnNo, seat: e.seat, label: historyLine(e, name), settled: e.settled, conflict: e.conflict }
  switch (a.kind) {
    case 'played':
    case 'opened':
      return { ...base, icon: a.kind, tiles: -a.tiles, points: a.points }
    case 'drew':
      return { ...base, icon: 'drew', tiles: 1, points: null }
    case 'passed':
      return { ...base, icon: 'passed', tiles: null, points: null }
    case 'skipped':
      return { ...base, icon: 'skipped', tiles: null, points: null }
    case 'dropped':
      return { ...base, icon: 'left', tiles: null, points: null }
  }
}
