// Snapshot → component props for the game screen. Pure, so it's tested in Node.

import type { ChatLine } from '../components/ChatPanel'
import type { HistoryLine } from '../components/HistoryPanel'
import type { PlayerRowView } from '../components/PlayersList'
import type { SetTone } from '../components/TileSet'
import type { Deck, GameSnapshot, Rules, TileId } from '../contract'
import { historyLine, playerStatus, setLabel } from '../model/labels'
import { nextSeat, orderPlayers } from '../model/layout'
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

export function playerRows(snap: GameSnapshot, now: number): PlayerRowView[] {
  const next = nextSeat(snap.players, snap.order, snap.turn.seat)
  return orderPlayers(snap.players, snap.order, snap.turn.seat).map((p) => ({
    seat: p.seat,
    name: p.name,
    status: playerStatus(p, snap.turn, now),
    tiles: p.tileCount,
    current: p.seat === snap.turn.seat,
    next: p.seat === next,
    you: p.seat === snap.you,
    presence: p.presence.kind,
    active: p.active,
  }))
}

export function historyLines(snap: GameSnapshot, nameOf: (seat: number) => string): HistoryLine[] {
  return snap.history.map((e) => ({
    turnNo: e.turnNo,
    text: historyLine(e, nameOf(e.seat)),
    settled: e.settled,
    warning: e.conflict ? `${nameOf(e.seat)} made two different moves for turn ${e.turnNo}` : undefined,
  }))
}

export function chatLines(snap: GameSnapshot, nameOf: (seat: number) => string): ChatLine[] {
  return snap.chat.map((m) => ({ id: m.id, seat: m.seat, name: nameOf(m.seat), text: m.text }))
}
