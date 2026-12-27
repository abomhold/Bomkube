import { describe, expect, it } from 'vitest'
import type { Config, GameState } from '../../engine'
import { signJoin } from '../../net/game/join'
import { RoomLog } from '../../net/game/room-log'
import { startGame } from '../../net/game/start'
import type { PlayerMove } from '../../net/log/engine-rules'
import { engineRules } from '../../net/log/engine-rules'
import { fakeCrypto, type SignedEvent, type Signer } from '../../net/log/event'
import { secretFor } from '../../net/log/testkit'
import { createNetworkSource, type NetworkSource } from './source'

const maya = fakeCrypto.signer(secretFor(0))
const sam = fakeCrypto.signer(secretFor(1))
const SECRET = new Uint8Array(16).fill(4)
type Log = RoomLog<Config, GameState, PlayerMove>

/** A room where Maya and Sam joined and Maya started a game with no opening rule. */
function room(): { log: Log; events: SignedEvent[] } {
  const log: Log = new RoomLog(engineRules, fakeCrypto, maya.pubkey)
  log.add(signJoin(maya, 'Maya', 10))
  log.add(signJoin(sam, 'Sam', 20))
  log.add(startGame(maya, log.members(), 0, 'd'.repeat(64), 30))
  return { log, events: [...log.all()] }
}

function source(log: Log, me: Signer, connected: string[] = []) {
  const saved: SignedEvent[] = []
  const published: SignedEvent[] = []
  let finish: () => void = () => {}
  const src: NetworkSource = createNetworkSource({
    log,
    signer: me,
    roomSecret: SECRET,
    connected: () => connected,
    save: (e) => {
      saved.push(e)
      return new Promise<void>((resolve) => {
        finish = () => resolve()
      })
    },
    publish: (e) => {
      published.push(e)
      log.add(e)
    },
    now: () => 1_000_000,
  })
  return { src, saved, published, finishSave: () => finish() }
}

const settle = () =>
  new Promise<void>((r) => {
    setTimeout(r, 0)
  })

/** Whoever is on turn first, and the other one. */
function onTurn(log: Log): [Signer, Signer] {
  const seat = engineRules.seatOnTurn(log.game()!.tip().state)
  return seat === 0 ? [maya, sam] : [sam, maya]
}

describe('the network GameSource', () => {
  it('shows the seat, names, rack and turn from the game', () => {
    const { log } = room()
    const { src } = source(log, maya, [sam.pubkey])
    const snap = src.getSnapshot()
    expect(snap.you).toBe(0)
    expect(snap.players.map((p) => [p.name, p.tileCount, p.presence.kind])).toEqual([
      ['Maya', 14, 'online'],
      ['Sam', 14, 'online'],
    ])
    expect(snap.rack).toHaveLength(14)
    expect(snap.result).toBeNull()
    expect(snap.sync).toEqual({ state: 'synced', peers: [{ name: 'Sam', state: 'connected' }] })
    expect(snap.roomCode).toMatch(/^[2-9A-HJ-NP-Z]{4}$/)
  })

  it('AC-NET-46: every peer that holds the genesis shows the same first snapshot for each seat', () => {
    const a = room()
    const b: Log = new RoomLog(engineRules, fakeCrypto, maya.pubkey)
    for (const e of [...a.events].reverse()) b.add(e)
    for (const me of [maya, sam]) {
      const x = source(a.log, me).src.getSnapshot()
      const y = source(b, me).src.getSnapshot()
      expect(y).toEqual(x)
    }
  })

  it('AC-NET-47: a play or draw out of turn, or one the engine refuses, signs and sends nothing', async () => {
    const { log } = room()
    const [, waiting] = onTurn(log)
    const out = source(log, waiting)
    out.src.draw()
    out.src.play([])
    const [mover] = onTurn(log)
    const bad = source(log, mover)
    bad.src.play([[1, 2]]) // not a set, and not from the rack
    await settle()
    expect([...out.saved, ...out.published, ...bad.saved, ...bad.published]).toEqual([])
    expect(log.all()).toHaveLength(3)
  })

  it('AC-NET-45 and AC-NET-47: a move is stored before it is sent, sent once, and a second tap meanwhile does nothing', async () => {
    const { log } = room()
    const [mover] = onTurn(log)
    const s = source(log, mover)
    s.src.draw()
    s.src.draw()
    await settle()
    expect(s.saved).toHaveLength(1)
    expect(s.published).toEqual([])
    expect(s.src.getSnapshot().sending).toBe(true)
    s.finishSave()
    await settle()
    expect(s.published).toEqual(s.saved)
    expect(s.src.getSnapshot().sending).toBe(false)
    expect(s.src.getSnapshot().turn.seat).not.toBe(s.src.getSnapshot().you)
    expect(s.src.getSnapshot().history.map((h) => h.action.kind)).toEqual(['drew'])
  })

  it('AC-NET-45: after a reload the stored move is back, and no new one is made', async () => {
    const { log } = room()
    const [mover] = onTurn(log)
    const s = source(log, mover)
    s.src.draw()
    s.finishSave()
    await settle()
    // The reload: a fresh log from what was stored.
    const reloaded: Log = new RoomLog(engineRules, fakeCrypto, maya.pubkey)
    for (const e of log.all()) reloaded.add(e)
    const again = source(reloaded, mover)
    expect(again.src.getSnapshot().turn.seat).not.toBe(again.src.getSnapshot().you)
    again.src.draw()
    await settle()
    expect(again.saved).toEqual([])
    expect(reloaded.all()).toHaveLength(4)
  })

  it('marks a move settled once a majority of seats has built on it', async () => {
    const { log } = room()
    const [first, second] = onTurn(log)
    const a = source(log, first)
    a.src.draw()
    a.finishSave()
    await settle()
    expect(a.src.getSnapshot().history.map((h) => h.settled)).toEqual([false])
    const b = source(log, second)
    b.src.draw()
    b.finishSave()
    await settle()
    expect(b.src.getSnapshot().history.map((h) => h.settled)).toEqual([true, false])
  })

  it('tells subscribers when the log changes', async () => {
    const { log } = room()
    const [mover] = onTurn(log)
    const s = source(log, mover)
    let calls = 0
    s.src.subscribe(() => calls++)
    s.src.draw()
    s.finishSave()
    await settle()
    expect(calls).toBeGreaterThan(0)
  })
})
