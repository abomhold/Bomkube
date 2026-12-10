import { describe, expect, it } from 'vitest'
import type { HistoryEntry, PlayerInfo, Turn } from '../contract'
import {
  ago,
  clock,
  doneHint,
  historyLine,
  nobodyOnline,
  noticeText,
  openingLine,
  playerStatus,
  setLabel,
  syncLabel,
  turnPill,
  waitingLine,
} from './labels'
import { nextSeat, orderPlayers, tileSizeFor } from './layout'
import { roomTag } from './room'

const now = 1_000_000_000
const turn: Turn = { seat: 1, deadline: now + 102_000, startedAt: now - 18_000, seen: true }
const player = (seat: number, extra: Partial<PlayerInfo> = {}): PlayerInfo => ({
  seat,
  name: `P${seat}`,
  tileCount: 14,
  opened: true,
  presence: { kind: 'online' },
  active: true,
  ...extra,
})

describe('labels', () => {
  it('formats clocks and durations', () => {
    expect(clock(102_000)).toBe('1:42')
    expect(clock(-1)).toBe('0:00')
    expect(ago(30_000)).toBe('just now')
    expect(ago(3 * 3_600_000)).toBe('3 h')
    expect(ago(72 * 3_600_000)).toBe('3 days')
  })

  it('describes sync', () => {
    expect(syncLabel({ state: 'synced', peers: [] }).text).toBe('Synced')
    expect(syncLabel({ state: 'offline', peers: [] }).tone).toBe('bad')
  })

  it('shows a countdown only when the pace has a timer', () => {
    expect(turnPill(turn, 1, 'Maya', 'live', now)).toBe('Your turn · 1:42')
    expect(turnPill(turn, 0, 'Maya', 'live', now)).toBe("Maya's turn · 1:42")
    expect(turnPill({ ...turn, deadline: null }, 0, 'Maya', 'mail', now)).toBe("Maya's turn")
  })

  it('describes players', () => {
    expect(playerStatus(player(1), turn, now)).toBe('Thinking')
    expect(playerStatus(player(1), { ...turn, seen: false }, now)).toBe("Hasn't seen it yet")
    expect(playerStatus(player(2, { opened: false }), turn, now)).toBe('Not opened yet')
    // Less clutter, criterion 8: plain waiting says nothing.
    expect(playerStatus(player(2), turn, now)).toBeNull()
    expect(playerStatus(player(2, { presence: { kind: 'away' } }), turn, now)).toBe('Away')
    expect(playerStatus(player(2, { presence: { kind: 'offline', lastSeen: now - 3 * 3_600_000 } }), turn, now)).toBe(
      'Last seen 3 h ago',
    )
    expect(playerStatus(player(2, { active: false }), turn, now)).toBe('Left the game')
  })

  it('describes opening progress, sets and history', () => {
    // Less clutter, criterion 4
    expect(openingLine(false, 30, 27)).toBe('Opening 27 / 30')
    expect(openingLine(true, 30, 27)).toBeNull()
    // Less clutter, criterion 1
    expect(setLabel({ kind: 'run', points: 30 }, false)).toBeNull()
    expect(setLabel({ kind: 'group', points: 21 }, false)).toBeNull()
    expect(setLabel({ kind: 'run', points: 27 }, true)).toBe('27')
    expect(setLabel({ kind: 'invalid', points: 0 }, true)).toBe('Not a set')
    expect(setLabel({ kind: 'invalid', points: 0 }, false)).toBe('Not a set')
    const e: HistoryEntry = {
      turnNo: 3,
      seat: 0,
      action: { kind: 'played', tiles: 1, points: 5 },
      settled: true,
      conflict: false,
      table: [],
    }
    expect(historyLine(e, 'Maya')).toBe('Maya played 1 tile')
    expect(historyLine({ ...e, action: { kind: 'skipped' } }, 'Sam')).toBe('Sam was skipped')
  })

  it('describes notices', () => {
    const vote = { id: 'v', kind: 'skip-vote' as const, seat: 2, yes: 3, needed: 4, of: 6, myVote: null }
    expect(noticeText(vote, () => 'Maya')).toBe("Maya's time is up. Skip their turn? 3 of 6 voted (4 needed)")
    expect(noticeText({ id: 's', kind: 'you-were-skipped', drew: 1 }, () => '')).toContain('You drew 1 tile.')
  })

  it('shows how long we have waited, by mail only', () => {
    expect(waitingLine('Sam', 'mail', { ...turn, startedAt: now - 2 * 3_600_000 }, now)).toBe('Waiting for Sam (2 h)')
    expect(waitingLine('Sam', 'live', turn, now)).toBeNull()
  })
})

describe('doneHint (less clutter, criterion 6)', () => {
  it('says nothing until a tile has moved', () => {
    expect(doneHint({ ok: false, code: 'invalid-sets', reason: 'Fix the sets marked red' }, false)).toBeNull()
  })
  it('gives the reason after a move', () => {
    expect(doneHint({ ok: false, code: 'invalid-sets', reason: 'Fix the sets marked red' }, true)).toBe(
      'Fix the sets marked red',
    )
  })
  it('leaves the opening total to the rack', () => {
    expect(doneHint({ ok: false, code: 'opening-points', reason: 'Opening needs 30 points' }, true)).toBeNull()
  })
  it('says nothing when Done is allowed or it is not your turn', () => {
    expect(doneHint({ ok: true }, true)).toBeNull()
    expect(doneHint({ ok: false, code: 'not-your-turn', reason: 'Not your turn' }, true)).toBeNull()
  })
})

describe('layout', () => {
  it('shrinks tiles in steps', () => {
    expect(tileSizeFor(10).w).toBe(46)
    expect(tileSizeFor(60).w).toBe(38)
    expect(tileSizeFor(200).w).toBe(32)
  })

  it('keeps turn order up to 6 players', () => {
    const ps = [0, 1, 2, 3].map((s) => player(s))
    expect(orderPlayers(ps, [2, 0, 3, 1], 3).map((p) => p.seat)).toEqual([2, 0, 3, 1])
  })

  it('pins the current and next player from 7 players', () => {
    const ps = Array.from({ length: 10 }, (_, s) => player(s))
    const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    expect(orderPlayers(ps, order, 6).map((p) => p.seat)).toEqual([6, 7, 8, 9, 0, 1, 2, 3, 4, 5])
  })

  it('skips inactive seats when finding the next player', () => {
    const ps = [player(0), player(1, { active: false }), player(2)]
    expect(nextSeat(ps, [0, 1, 2], 0)).toBe(2)
    expect(nextSeat(ps, [0, 1, 2], 2)).toBe(0)
  })
})

describe('roomTag', () => {
  it('is stable and four characters from a safe alphabet', () => {
    const a = roomTag('s3cr3t-link-key')
    expect(a).toEqual(roomTag('s3cr3t-link-key'))
    expect(a.code).toMatch(/^[2-9A-HJKMNP-Z]{4}$/)
    expect(roomTag('other').code).not.toBe(a.code)
  })
})

describe('nobodyOnline', () => {
  it('AC-DEMO-13: true only when there is at least one peer and all of them are lost', () => {
    expect(nobodyOnline({ state: 'synced', peers: [] })).toBe(false)
    expect(nobodyOnline({ state: 'offline', peers: [{ name: 'Maya', state: 'lost' }] })).toBe(true)
    expect(
      nobodyOnline({
        state: 'synced',
        peers: [
          { name: 'Maya', state: 'lost' },
          { name: 'Sam', state: 'connected' },
        ],
      }),
    ).toBe(false)
  })
})
