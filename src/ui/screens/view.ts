// Snapshot → component props for the game screen. Pure, so it's tested in Node.

import type { ChatLine } from '../components/ChatPanel'
import type { ScoreRowView } from '../components/Scoreboard'
import type { SetTone } from '../components/TileSet'
import type { Deck, GameSnapshot, Rules, TileId } from '../contract'
import { setLabel } from '../model/labels'
import { nextSeat, orderPlayers } from '../model/layout'
import { type HistoryRow, historyRow, playerPoints, statusIcon } from '../model/scoreboard'
import { type TileFace, tileFace } from '../model/tiles'

export function setViews(
  deck: Deck,
  rules: Rules,
  sets: Array<{ tiles: TileId[]; changed: boolean }>,
): Array<{ tiles: TileFace[]; label: string | null; tone: SetTone }> {
  return sets.map((s) => {
    const check = rules.checkSet(deck, s.tiles)
    const tone: SetTone = check.kind === 'invalid' ? 'invalid' : s.changed ? 'building' : 'normal'
    return { tiles: s.tiles.map((id) => tileFace(deck, id)), label: setLabel(check, s.changed), tone }
  })
}

export function scoreRows(snap: GameSnapshot, now: number): ScoreRowView[] {
  const next = nextSeat(snap.players, snap.order, snap.turn.seat)
  const points = playerPoints(snap.history)
  return orderPlayers(snap.players, snap.order, snap.turn.seat).map((p) => ({
    seat: p.seat,
    name: p.name,
    you: p.seat === snap.you,
    current: p.seat === snap.turn.seat,
    active: p.active,
    status: statusIcon(p, snap.turn, next, now),
    tiles: p.tileCount,
    points: points.get(p.seat) ?? 0,
  }))
}

export function historyRows(
  snap: GameSnapshot,
  nameOf: (seat: number) => string,
): Array<HistoryRow & { name: string }> {
  return snap.history.map((e) => ({ ...historyRow(e, nameOf(e.seat)), name: nameOf(e.seat) }))
}

export function chatLines(snap: GameSnapshot, nameOf: (seat: number) => string): ChatLine[] {
  return snap.chat.map((m) => ({ id: m.id, seat: m.seat, name: nameOf(m.seat), text: m.text }))
}
