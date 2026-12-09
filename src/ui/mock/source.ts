// A fake GameSource: holds a snapshot, applies your moves, and lets the other players take
// quick turns (they just draw) so the demo comes back round to you. Timing is injected so
// tests can drive it.

import type { GameSnapshot, GameSource, HistoryEntry, Seat, TileId } from '../contract'
import { nextSeat } from '../model/layout'
import { normalCount } from '../model/tiles'
import { checkSet } from './rules'

export interface MockClock {
  now: () => number
  later: (fn: () => void, ms: number) => void
}

export const realClock: MockClock = { now: () => Date.now(), later: (fn, ms) => void setTimeout(fn, ms) }

const TURN_MS = 120_000

export function createMockSource(initial: GameSnapshot, clock: MockClock = realClock): GameSource {
  let snap = initial
  const listeners = new Set<() => void>()
  const update = (fn: (s: GameSnapshot) => GameSnapshot) => {
    snap = fn(snap)
    for (const l of listeners) l()
  }

  const record = (seat: Seat, action: HistoryEntry['action']) =>
    update((s) => ({
      ...s,
      history: [
        ...s.history.map((e) => ({ ...e, settled: true })),
        { turnNo: s.history.length + 1, seat, action, settled: false, conflict: false, table: s.table },
      ],
    }))

  const nextTurn = () => {
    update((s) => {
      const seat = nextSeat(s.players, s.order, s.turn.seat)
      const now = clock.now()
      const deadline = s.pace === 'mail' ? null : now + TURN_MS
      return { ...s, turn: { seat, deadline, startedAt: now, seen: true } }
    })
    // In the demo the others draw after a moment; by mail they keep you waiting.
    if (snap.turn.seat !== snap.you && snap.pace !== 'mail') clock.later(botTurn, 1500)
  }

  const botTurn = () => {
    const seat = snap.turn.seat
    if (seat === snap.you) return
    update((s) => ({
      ...s,
      poolCount: Math.max(0, s.poolCount - 1),
      players: s.players.map((p) => (p.seat === seat ? { ...p, tileCount: p.tileCount + 1 } : p)),
    }))
    record(seat, { kind: 'drew' })
    nextTurn()
  }

  const yourTurn = () => snap.turn.seat === snap.you && !snap.sending

  return {
    getSnapshot: () => snap,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    play(table) {
      if (!yourTurn()) return
      const prevTable = snap.table
      const before = new Set(prevTable.flat())
      const added = table.flat().filter((id) => !before.has(id))
      const wasOpened = snap.players[snap.you]?.opened ?? true
      update((s) => ({
        ...s,
        table,
        rack: s.rack.filter((id) => !added.includes(id)),
        sending: true,
        players: s.players.map((p) =>
          p.seat === s.you ? { ...p, opened: true, tileCount: p.tileCount - added.length } : p,
        ),
      }))
      const oldSets = new Set(prevTable.map((x) => x.join(',')))
      const points = table
        .filter((x) => !oldSets.has(x.join(',')))
        .reduce((n, x) => n + checkSet(snap.deck, x).points, 0)
      record(
        snap.you,
        wasOpened ? { kind: 'played', tiles: added.length } : { kind: 'opened', tiles: added.length, points },
      )
      clock.later(() => {
        update((s) => ({ ...s, sending: false }))
        nextTurn()
      }, 800)
    },

    draw() {
      if (!yourTurn()) return
      const tile = freeTile(snap)
      update((s) => ({
        ...s,
        rack: tile === null ? s.rack : [...s.rack, tile],
        poolCount: Math.max(0, s.poolCount - 1),
        players: s.players.map((p) => (p.seat === s.you && tile !== null ? { ...p, tileCount: p.tileCount + 1 } : p)),
      }))
      record(snap.you, tile === null ? { kind: 'passed' } : { kind: 'drew' })
      nextTurn()
    },

    vote(noticeId, yes) {
      update((s) => ({
        ...s,
        notices: s.notices.map((n) =>
          n.id === noticeId && n.kind === 'skip-vote' && n.myVote === null
            ? { ...n, myVote: yes, yes: n.yes + (yes ? 1 : 0) }
            : n,
        ),
      }))
    },

    dismiss(noticeId) {
      update((s) => ({ ...s, notices: s.notices.filter((n) => n.id !== noticeId) }))
    },

    chat(text) {
      const trimmed = text.trim()
      if (!trimmed) return
      update((s) => ({
        ...s,
        chat: [...s.chat, { id: `c${s.chat.length}-${clock.now()}`, seat: s.you, text: trimmed, at: clock.now() }],
      }))
    },
  }
}

/** A numbered tile that's neither on the table nor in your rack, to "draw" in the demo. */
function freeTile(s: GameSnapshot): TileId | null {
  const used = new Set([...s.table.flat(), ...s.rack])
  // Step through ids with a stride so draws look random-ish but stay deterministic.
  const n = normalCount(s.deck)
  for (let i = 0; i < n; i++) {
    const id = (s.history.length * 37 + i * 29) % n
    if (!used.has(id)) return id
  }
  return null
}
