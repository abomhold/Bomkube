import { describe, expect, it } from 'vitest'
import { ana, type GameLog, maya, playOut, sam, tinyRoom } from '../../net/game/testing'
import type { SignedEvent, Signer } from '../../net/log/event'
import { createNetworkSource } from './source'

const SECRET = new Uint8Array(16).fill(4)
const settle = () =>
  new Promise<void>((r) => {
    setTimeout(r, 0)
  })

function source(log: GameLog, me: Signer, connected: string[]) {
  const saved: SignedEvent[] = []
  const published: SignedEvent[] = []
  const src = createNetworkSource({
    log,
    signer: me,
    roomSecret: SECRET,
    connected: () => connected,
    save: async (e) => {
      saved.push(e)
    },
    publish: (e) => {
      published.push(e)
      log.add(e)
    },
    now: () => 1_000_000,
    random: (n) => new Uint8Array(n).fill(7),
  })
  return { src, saved, published }
}

const over = (n: number) => {
  const r = tinyRoom(n)
  playOut(r.log)
  return r.log
}

describe('Play again in the network GameSource', () => {
  it('AC-UI-45: a finished game offers Play again, naming who is in, who it waits for and who is away', async () => {
    const log = over(3)
    const m = source(log, maya, [sam.pubkey])
    expect(m.src.getSnapshot().rematch).toEqual({
      in: false,
      inNames: [],
      waitingFor: ['Maya', 'Sam', 'Ana'],
      notConnected: ['Ana'],
      startWith: null,
    })
    m.src.playAgain?.()
    await settle()
    expect(m.saved).toHaveLength(1)
    expect(m.published).toEqual(m.saved)
    expect(m.src.getSnapshot().rematch).toMatchObject({ in: true, inNames: ['Maya'], waitingFor: ['Sam', 'Ana'] })
    m.src.playAgain?.()
    await settle()
    expect(m.saved).toHaveLength(1)
  })

  it('AC-UI-47: Start with N appears once you and another are in, and starts with those who are in', async () => {
    const log = over(3)
    const m = source(log, maya, [sam.pubkey, ana.pubkey])
    const s = source(log, sam, [maya.pubkey, ana.pubkey])
    const a = source(log, ana, [maya.pubkey, sam.pubkey])
    s.src.playAgain?.()
    await settle()
    expect(s.src.getSnapshot().rematch?.startWith).toBeNull()
    expect(m.src.getSnapshot().rematch?.startWith).toBeNull()
    m.src.playAgain?.()
    await settle()
    expect(m.src.getSnapshot().rematch?.startWith).toBe(2)
    expect(a.src.getSnapshot().rematch?.startWith).toBeNull()
    const done = log.game()!.game
    s.src.startNow?.()
    await settle()
    const next = log.game()!
    expect(next.game).not.toBe(done)
    expect(next.root.keys).toEqual([maya.pubkey, sam.pubkey])
    expect(s.src.getSnapshot().result).toBeNull()
    expect(s.src.getSnapshot().you).toBe(1)
    // Ana watches, and is told.
    const snap = a.src.getSnapshot()
    expect(snap.you).toBe(-1)
    expect(snap.notices).toEqual([{ id: `left-out-${next.game}`, kind: 'started-without-you' }])
    a.src.dismiss(`left-out-${next.game}`)
    expect(a.src.getSnapshot().notices).toEqual([])
  })

  it('AC-UI-46: once everyone is in, the lowest key among the connected seats starts, exactly once', async () => {
    const log = over(2)
    const m = source(log, maya, [sam.pubkey])
    const s = source(log, sam, [maya.pubkey])
    const done = log.game()!.game
    m.src.playAgain?.()
    s.src.playAgain?.()
    await settle()
    await settle()
    const next = log.game()!
    expect(next.game).not.toBe(done)
    const starter = maya.pubkey < sam.pubkey ? m : s
    const other = starter === m ? s : m
    const geneses = (x: typeof m) => x.published.filter((e) => JSON.parse(e.content).t === 'genesis')
    expect(geneses(starter)).toHaveLength(1)
    expect(geneses(other)).toHaveLength(0)
    expect(m.src.getSnapshot().result).toBeNull()
  })

  it('an unfinished game, or one this browser has no seat in, offers no Play again', () => {
    const { log } = tinyRoom(2)
    expect(source(log, maya, []).src.getSnapshot().rematch).toBeNull()
    const done = over(2)
    expect(source(done, ana, []).src.getSnapshot().rematch).toBeNull()
  })
})
