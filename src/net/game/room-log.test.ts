import { describe, expect, it } from 'vitest'
import { signMove } from '../log/author'
import { engineRules } from '../log/engine-rules'
import { fakeCrypto, type SignedEvent } from '../log/event'
import { secretFor } from '../log/testkit'
import { PeerSet } from '../peers/peer-set'
import { TestNet } from '../peers/testnet'
import { signJoin } from './join'
import { RoomLog } from './room-log'
import { startGame } from './start'

const [maya, sam, ana] = [0, 1, 2].map((i) => fakeCrypto.signer(secretFor(i))) as [
  ReturnType<typeof fakeCrypto.signer>,
  ReturnType<typeof fakeCrypto.signer>,
  ReturnType<typeof fakeCrypto.signer>,
]
const SEED = 'c'.repeat(64)
const roomLog = () => new RoomLog(engineRules, fakeCrypto, maya.pubkey)

function joined(log = roomLog()) {
  log.add(signJoin(maya, 'Maya', 10))
  log.add(signJoin(sam, 'Sam', 20))
  return log
}

describe('members', () => {
  it('AC-NET-51: lists keys in the order of their first join, under their latest name', () => {
    const log = roomLog()
    expect(log.add(signJoin(sam, 'Sam', 20))).toBe('new')
    expect(log.add(signJoin(maya, 'Maya', 10))).toBe('new')
    expect(log.add(signJoin(sam, 'Samuel', 30))).toBe('new')
    expect(log.add(signJoin(ana, 'Ana', 25))).toBe('new')
    expect(log.members()).toEqual([
      { key: maya.pubkey, name: 'Maya' },
      { key: sam.pubkey, name: 'Samuel' },
      { key: ana.pubkey, name: 'Ana' },
    ])
  })

  it('AC-NET-51: refuses a join with a broken signature, and knows a duplicate', () => {
    const log = roomLog()
    const j = signJoin(sam, 'Sam', 20)
    expect(log.add({ ...j, sig: '0'.repeat(128) })).toBe('rejected')
    expect(log.add({ ...j, content: JSON.stringify({ t: 'join', v: 1, name: 'Eve' }) })).toBe('rejected')
    expect(log.add(j)).toBe('new')
    expect(log.add(j)).toBe('known')
    expect(log.has(j.id)).toBe(true)
    expect(log.members()).toHaveLength(1)
  })
})

describe('the game', () => {
  it('AC-NET-49: a genesis signed by any key but the creator is rejected', () => {
    const log = joined()
    expect(log.add(startGame(sam, log.members(), 30, SEED, 40))).toBe('rejected')
    expect(log.game()).toBeNull()
    expect(log.tip()).toBeNull()
    const g = startGame(maya, log.members(), 30, SEED, 50)
    expect(log.add(g)).toBe('new')
    expect(log.game()?.game).toBe(g.id)
    expect(log.tip()).toBe(g.id)
  })

  it('takes moves into the game, and holds moves that arrive before their genesis', () => {
    const log = joined()
    const g = startGame(maya, log.members(), 0, SEED, 50)
    const full = joined()
    full.add(g)
    const h = full.game()
    if (!h) throw new Error('no game')
    const seat = engineRules.seatOnTurn(h.tip().state) as number
    const m = signMove(engineRules, [maya, sam][seat]!, g.id, h.tip(), { type: 'draw' }, 60)
    if ('error' in m) throw new Error(m.error)

    expect(log.add(m)).toBe('new')
    expect(log.has(m.id)).toBe(true)
    expect(log.add(g)).toBe('new')
    expect(log.tip()).toBe(m.id)
    expect(log.all().map((e) => e.id)).toEqual(
      full
        .all()
        .map((e) => e.id)
        .concat(m.id),
    )
  })

  it("the latest Start by the creator is the room's game, whatever order they arrive in", () => {
    const a = joined()
    const b = joined()
    const early = startGame(maya, a.members(), 30, SEED, 50)
    const late = startGame(maya, a.members(), 0, SEED, 60)
    a.add(late)
    a.add(early)
    b.add(early)
    b.add(late)
    expect(a.game()?.game).toBe(late.id)
    expect(b.game()?.game).toBe(late.id)
  })

  it('AC-NET-46: Start seats the joined keys in join order, with the creator seed and the chosen opening points', () => {
    const log = joined()
    const g = startGame(maya, log.members(), 50, SEED, 50)
    const content = JSON.parse(g.content)
    expect(content.seats).toEqual([maya.pubkey, sam.pubkey])
    expect(content.seed).toBe(SEED)
    expect(content.config.openingPoints).toBe(50)
    // Fewer than two players, or a signer who hasn't joined, can't start.
    expect(() => startGame(ana, log.members(), 30, SEED, 50)).toThrow()
    expect(() => startGame(maya, log.members().slice(0, 1), 30, SEED, 50)).toThrow()
  })
})

describe('syncing a room', () => {
  it('AC-NET-49: join events and the game sync between peers like game events', () => {
    const net = new TestNet(7)
    const logs = [roomLog(), roomLog()] as const
    const sets = logs.map(
      (log, i) =>
        new PeerSet({
          secret: new Uint8Array(16).fill(4),
          key: [maya, sam][i]!.pubkey,
          store: log,
          dialer: net.dialer([maya, sam][i]!.pubkey),
          timer: net.clock,
        }),
    )
    for (const s of sets) net.register(s)
    sets[0]!.publish(signJoin(maya, 'Maya', 10))
    sets[1]!.publish(signJoin(sam, 'Sam', 20))
    net.link(maya.pubkey, sam.pubkey)
    net.run(5_000)
    expect(logs[1].members().map((m) => m.name)).toEqual(['Maya', 'Sam'])
    const g = startGame(maya, logs[0].members(), 30, SEED, 30)
    sets[0]!.publish(g)
    net.run(5_000)
    expect(logs[1].game()?.game).toBe(g.id)
    expect(logs[0].all().map((e: SignedEvent) => e.id)).toEqual(logs[1].all().map((e: SignedEvent) => e.id))
  })
})
