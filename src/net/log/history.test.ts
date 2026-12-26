import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { signGenesis, signMove, signVote } from './author'
import { engineRules } from './engine-rules'
import { GAME_KIND, nostrCrypto, type SignedEvent } from './event'
import { History, MAX_WAITING_PER_SIGNER, voteNodeId } from './history'
import {
  easyConfig,
  type GameNode,
  moveOn,
  playOrDraw,
  SEED,
  secretFor,
  somePlay,
  type Table,
  table,
  voteOn,
} from './testkit'

const turnAt = (n: GameNode) => engineRules.seatOnTurn(n.state) as number

/** Plays `k` moves on the current tip, returning the events. */
function play(t: Table, h: ReturnType<Table['history']>, k: number): SignedEvent[] {
  const out: SignedEvent[] = []
  for (let i = 0; i < k; i++) {
    const e = moveOn(t, h.tip(), playOrDraw(h.tip().state))
    expect(h.add(e).status).toBe('added')
    out.push(e)
  }
  return out
}

describe('History: moves', () => {
  it('starts at genesis with a seat on turn', () => {
    const t = table(4)
    const h = t.history()
    expect(h.tip().id).toBe(t.genesis.id)
    expect(h.game).toBe(t.genesis.id)
    expect(turnAt(h.tip())).toBeGreaterThanOrEqual(0)
  })

  it('AC-NET-10: accepts moves by the seat on turn and advances the tip', () => {
    const t = table(4)
    const h = t.history()
    const evs = play(t, h, 6)
    expect(h.chain().map((n) => n.id)).toEqual([t.genesis.id, ...evs.map((e) => e.id)])
    expect(h.tip().depth).toBe(6)
  })

  it('AC-NET-10, AC-NET-14: rejects junk, wrong signer, wrong turnNo, bad hash, illegal and network-only moves', () => {
    const t = table(4)
    const h = t.history()
    const g = h.root
    const onTurn = turnAt(g)
    const other = (onTurn + 1) % 4
    expect(h.add(null).status).toBe('rejected')
    expect(h.add({ id: 'x' }).status).toBe('rejected')
    expect(h.add(moveOn(t, g, { type: 'draw' }, other))).toMatchObject({ reason: 'not this key’s turn' })

    const good = moveOn(t, g)
    const tamper = (patch: Record<string, unknown>) => {
      const c = { ...JSON.parse(good.content), ...patch }
      return t.signers[onTurn]!.sign({ kind: good.kind, created_at: 5, tags: [], content: JSON.stringify(c) })
    }
    expect(h.add(tamper({ turnNo: 2 }))).toMatchObject({ reason: 'wrong turnNo' })
    expect(h.add(tamper({ stateHash: 'ff' }))).toMatchObject({ reason: 'stateHash mismatch' })
    expect(h.add(tamper({ move: { type: 'play', table: 'x' } }))).toMatchObject({ reason: 'invalid move' })
    expect(h.add(tamper({ move: { type: 'play', table: [] } }))).toMatchObject({
      reason: expect.stringMatching(/^illegal move: nothing-played/),
    })
    expect(h.add(tamper({ move: { type: 'skip' } }))).toMatchObject({ reason: 'invalid move' })
    expect(h.add(tamper({ game: 'b'.repeat(64) }))).toMatchObject({ reason: 'another game' })
    expect(h.add(tamper({ extra: 1 }))).toMatchObject({ reason: 'bad content' })
    // A forgery that reuses a real event's ID must not get the real event ignored later.
    expect(h.add({ ...good, content: good.content.replace('"turnNo":1', '"turnNo":2') })).toMatchObject({
      reason: 'bad id or signature',
    })
    expect(h.add(t.genesis).status).toBe('duplicate')
    expect(h.add(good).status).toBe('added')
    expect(h.add(good).status).toBe('duplicate')
  })

  it('AC-NET-11: holds a move whose parent is missing until the parent arrives', () => {
    const t = table(3)
    const a = t.history()
    const evs = play(t, a, 3)
    const b = t.history()
    expect(b.add(evs[2]).status).toBe('pending')
    expect(b.add(evs[1]).status).toBe('pending')
    expect(b.tip().id).toBe(t.genesis.id)
    expect(b.add(evs[0]).status).toBe('added')
    expect(b.tip().id).toBe(evs[2]!.id)
    expect(b.allEvents()).toHaveLength(4)
  })

  it('AC-NET-13: drops a waiting event once its parent turns out to make it invalid', () => {
    const t = table(3)
    const a = t.history()
    const [m1] = play(t, a, 1)
    const wrong = moveOn(t, a.tip(), { type: 'draw' }, (turnAt(a.tip()) + 1) % 3)
    const b = t.history()
    expect(b.add(wrong).status).toBe('pending')
    b.add(m1)
    expect(b.hasEvent(wrong.id)).toBe(false)
    expect(b.add(wrong).status).toBe('rejected')
  })

  it('AC-NET-16: rejects moves after the game ends', () => {
    const t = table(3)
    const h = t.history()
    while (!h.tip().state.result) play(t, h, 1)
    const end = h.tip()
    expect(turnAt(end)).toBeNull()
    const after = signMove(engineRules, t.signers[0]!, h.game, end, { type: 'draw' }, 9)
    expect(after).toMatchObject({ error: expect.stringMatching(/^game-over/) })
    // A client that signs one anyway, or votes, is refused by everyone else.
    const forced = {
      t: 'move',
      game: h.game,
      turnNo: end.depth + 1,
      prev: end.id,
      move: { type: 'draw' },
      stateHash: 'x',
    }
    for (const s of t.signers) {
      const e = s.sign({ kind: GAME_KIND, created_at: 9, tags: [], content: JSON.stringify(forced) })
      expect(h.add(e)).toMatchObject({ reason: 'game over' })
    }
    const fresh = t.crypto.signer(secretFor(99)).pubkey
    for (const vote of [
      voteOn(t, end.id, 0, 'skip', 1),
      voteOn(t, end.id, 0, 'drop', 1),
      voteOn(t, end.id, 0, 'rekey', 1, fresh),
    ])
      expect(h.add(vote)).toMatchObject({ reason: 'game over' })
  })

  it('AC-NET-9: works with real Schnorr signatures', () => {
    const t = table(3, { crypto: nostrCrypto })
    const h = t.history()
    const evs = play(t, h, 2)
    const b = new History(engineRules, nostrCrypto, JSON.parse(JSON.stringify(t.genesis)))
    for (const e of evs) expect(b.add(JSON.parse(JSON.stringify(e))).status).toBe('added')
    const forged = { ...evs[0]!, sig: 'f'.repeat(128), id: 'c'.repeat(64) }
    expect(t.history().add(forged).status).toBe('rejected')
    expect(secretFor(0)).toHaveLength(32)
  })
})

describe('History: fork choice', () => {
  it('AC-NET-22, AC-NET-23: prefers the longer chain', () => {
    const t = table(3)
    const h = t.history()
    const a1 = moveOn(t, h.root, somePlay(h.root.state))
    const b1 = moveOn(t, h.root, { type: 'draw' })
    h.add(a1)
    h.add(b1)
    const nodeB = h.node(b1.id)!
    const b2 = moveOn(t, nodeB, playOrDraw(nodeB.state))
    h.add(b2)
    expect(h.tip().id).toBe(b2.id)
    expect(h.equivocations()).toEqual([{ prev: h.root.id, seat: turnAt(h.root), moves: [a1.id, b1.id] }])
  })

  it('AC-NET-22: at equal length a move beats a vote node, then the lower ID wins', () => {
    const t = table(5)
    const h = t.history()
    const onTurn = turnAt(h.root)
    const voters = [0, 1, 2, 3, 4].filter((s) => s !== onTurn).slice(0, 3)
    for (const v of voters) h.add(voteOn(t, h.root.id, v, 'skip', onTurn))
    const vId = voteNodeId(h.root.id, 'skip', onTurn)
    expect(h.tip().id).toBe(vId)
    const m = moveOn(t, h.root)
    h.add(m)
    expect(h.tip().id).toBe(m.id)
    const m2 = moveOn(t, h.root, { type: 'draw' })
    h.add(m2)
    expect(h.tip().id).toBe([m.id, m2.id].sort()[0])
  })
})

describe('History: votes', () => {
  function skipAll(n: number, voters: number) {
    const t = table(n)
    const h = t.history()
    const target = turnAt(h.root)
    const others = Array.from({ length: n }, (_, i) => i).filter((s) => s !== target)
    for (const v of others.slice(0, voters)) h.add(voteOn(t, h.root.id, v, 'skip', target))
    return { h, target, t }
  }

  it('AC-NET-17: passes with votes from more than half of all active seats', () => {
    expect(skipAll(4, 2).h.tip().kind).toBe('genesis')
    expect(skipAll(4, 3).h.tip().kind).toBe('vote')
    expect(skipAll(10, 5).h.tip().kind).toBe('genesis')
    expect(skipAll(10, 6).h.tip().kind).toBe('vote')
  })

  it('AC-NET-18: never passes with 2 players', () => {
    expect(skipAll(2, 1).h.tip().kind).toBe('genesis')
  })

  it("AC-NET-17: doesn't count the target's own vote, or a voter twice", () => {
    const { h, target, t } = skipAll(4, 2)
    h.add(voteOn(t, h.root.id, target, 'skip', target))
    expect(h.voters(h.root.id, 'skip', target)).toHaveLength(2)
    expect(h.tip().kind).toBe('genesis')
  })

  it('AC-NET-19: a skip moves the turn on; votes about a seat not on turn are rejected', () => {
    const { h, target, t } = skipAll(4, 3)
    expect(turnAt(h.tip())).not.toBe(target)
    expect(h.add(voteOn(t, h.root.id, (target + 1) % 4, 'skip', (target + 2) % 4))).toMatchObject({
      reason: 'skip target is not on turn',
    })
  })

  it('AC-NET-20: drop removes a seat and lowers the threshold', () => {
    const t = table(5)
    const h = t.history()
    const gone = (turnAt(h.root) + 2) % 5
    const voters = [0, 1, 2, 3, 4].filter((s) => s !== gone)
    for (const v of voters.slice(0, 3)) h.add(voteOn(t, h.root.id, v, 'drop', gone))
    const d = h.tip()
    expect(d.vote).toEqual({ kind: 'drop' })
    expect(engineRules.isActive(d.state, gone)).toBe(false)
    expect(h.add(voteOn(t, d.id, gone, 'skip', turnAt(d)))).toMatchObject({ reason: 'voter has no active seat' })
    // 4 active seats now: 3 votes pass a skip.
    const target = turnAt(d)
    for (const v of voters.filter((s) => s !== target).slice(0, 3)) h.add(voteOn(t, d.id, v, 'skip', target))
    expect(h.tip().vote).toEqual({ kind: 'skip' })
  })

  it('AC-NET-20: the majority is counted without a dropped seat: of 4 seats, 2 votes pass once one has left', () => {
    const t = table(4)
    const h = t.history()
    const [a, b, c, gone] = h.root.state.order as [number, number, number, number]
    for (const v of [a, b, c]) h.add(voteOn(t, h.root.id, v, 'drop', gone))
    const d = h.tip()
    expect(turnAt(d)).toBe(a)
    h.add(voteOn(t, d.id, b, 'skip', a))
    expect(h.tip().id).toBe(d.id)
    h.add(voteOn(t, d.id, c, 'skip', a))
    expect(h.tip().vote).toEqual({ kind: 'skip' })
  })

  it('AC-NET-30: a drop or rekey about a seat that has left is refused', () => {
    const t = table(5)
    const h = t.history()
    const [a, b, c, d, gone] = h.root.state.order as [number, number, number, number, number]
    for (const v of [a, b, c]) h.add(voteOn(t, h.root.id, v, 'drop', gone))
    const id = h.tip().id
    const fresh = t.crypto.signer(secretFor(99)).pubkey
    expect(h.add(voteOn(t, id, d, 'drop', gone))).toMatchObject({ reason: 'target seat not active' })
    expect(h.add(voteOn(t, id, d, 'rekey', gone, fresh))).toMatchObject({ reason: 'target seat not active' })
  })

  it('AC-NET-21: rekey rebinds a seat: the new key can move, the old one cannot', () => {
    const t = table(4)
    const h = t.history()
    const seat = turnAt(h.root)
    const fresh = t.crypto.signer(secretFor(99))
    const others = [0, 1, 2, 3].filter((s) => s !== seat)
    for (const v of others) h.add(voteOn(t, h.root.id, v, 'rekey', seat, fresh.pubkey))
    const r = h.tip()
    expect(r.keys[seat]).toBe(fresh.pubkey)
    expect(turnAt(r)).toBe(seat)
    const old = moveOn(t, r, { type: 'draw' }, seat)
    expect(h.add(old)).toMatchObject({ reason: 'not this key’s turn' })
    const ok = signMove(engineRules, fresh, h.game, r, { type: 'draw' }, 4)
    expect(h.add(ok).status).toBe('added')
    expect(h.add(voteOn(t, r.id, 0, 'rekey', 1, fresh.pubkey))).toMatchObject({
      reason: 'rekey to a key already seated',
    })
  })

  it('AC-NET-11: a vote can arrive before the node it votes on', () => {
    const t = table(4)
    const a = t.history()
    const [m] = play(t, a, 1)
    const target = turnAt(a.tip())
    const votes = [0, 1, 2, 3].filter((s) => s !== target).map((v) => voteOn(t, m!.id, v, 'skip', target))
    const b = t.history()
    for (const v of votes) expect(b.add(v).status).toBe('pending')
    b.add(m)
    expect(b.tip().id).toBe(voteNodeId(m!.id, 'skip', target))
  })
})

describe('History: untrusted senders and bad genesis', () => {
  it('AC-NET-12: keeps a waiting event only from a seated key, and forwards nothing else', () => {
    const t = table(3)
    const h = t.history()
    const outsider = t.crypto.signer(secretFor(77))
    const unknown = 'f'.repeat(64)
    expect(h.add(signVote(outsider, h.game, unknown, 'skip', 0, 1))).toMatchObject({ reason: 'signer has no seat' })
    expect(h.add(voteOn(t, unknown, 1, 'skip', 0)).status).toBe('pending')
    expect(h.allEvents()).toHaveLength(2)
  })

  it('AC-NET-12: holds at most MAX_WAITING_PER_SIGNER waiting events per signer', () => {
    const t = table(3)
    const h = t.history()
    for (let i = 0; i < MAX_WAITING_PER_SIGNER; i++)
      expect(h.add(voteOn(t, i.toString(16).padStart(64, '0'), 1, 'skip', 0)).status).toBe('pending')
    expect(h.add(voteOn(t, 'e'.repeat(64), 1, 'skip', 0))).toMatchObject({ reason: 'too many waiting events' })
    expect(h.allEvents()).toHaveLength(MAX_WAITING_PER_SIGNER + 1)
    // Another signer has their own allowance.
    expect(h.add(voteOn(t, 'e'.repeat(64), 2, 'skip', 0)).status).toBe('pending')
  })

  it('AC-NET-12: a key bound by a rekey may have events waiting too', () => {
    const t = table(4)
    const h = t.history()
    const seat = turnAt(h.root)
    const fresh = t.crypto.signer(secretFor(99))
    for (const v of [0, 1, 2, 3].filter((s) => s !== seat)) h.add(voteOn(t, h.root.id, v, 'rekey', seat, fresh.pubkey))
    expect(h.add(signVote(fresh, h.game, 'f'.repeat(64), 'skip', 0, 1)).status).toBe('pending')
  })

  it('AC-NET-13: rejects everything waiting on a parent that turns out invalid', () => {
    const t = table(3)
    const a = t.history()
    const [m1] = play(t, a, 1)
    const wrong = moveOn(t, a.tip(), { type: 'draw' }, (turnAt(a.tip()) + 1) % 3)
    const child = signMove(
      engineRules,
      t.signers[0]!,
      a.game,
      { ...a.tip(), id: wrong.id, depth: 2 },
      { type: 'draw' },
      3,
    )
    if ('error' in child) throw new Error(child.error)
    const b = t.history()
    expect(b.add(child).status).toBe('pending')
    expect(b.add(wrong).status).toBe('pending')
    b.add(m1)
    expect(b.hasEvent(child.id)).toBe(false)
    expect(b.add(child)).toMatchObject({ reason: 'already rejected' })
  })

  it('AC-NET-15: refuses a genesis the rules cannot start', () => {
    const badConfig = table(3, { config: { ...easyConfig(3), copies: 0 } })
    expect(() => badConfig.history()).toThrow('invalid game config')
    const t = table(3)
    const bad = signGenesis(
      t.signers[0]!,
      easyConfig(3),
      t.signers.map((s) => s.pubkey),
      'z'.repeat(64),
      1,
    )
    expect(() => new History(engineRules, t.crypto, bad)).toThrow('not a genesis event')
    const noDeal = signGenesis(
      t.signers[0]!,
      { ...easyConfig(3), handSize: 64, copies: 15 }, // 180 tiles: enough for two hands of 64, not three
      t.signers.map((s) => s.pubkey),
      SEED,
      1,
    )
    expect(() => new History(engineRules, t.crypto, noDeal)).toThrow('invalid game config')
    const cannotDeal = { ...engineRules, init: () => ({ ok: false as const, error: 'no deal' }) }
    expect(() => new History(cannotDeal, t.crypto, table(3).genesis)).toThrow('cannot start: no deal')
  })
})

describe('History: convergence', () => {
  it('AC-NET-24: picks the same chain whatever order the same events arrive in', async () => {
    // A messy tree: forks, take-backs and votes, then every permutation sample must agree.
    const t = table(5)
    const h = t.history()
    const evs: SignedEvent[] = []
    const add = (e: SignedEvent) => {
      h.add(e)
      evs.push(e)
    }
    const m1 = moveOn(t, h.root)
    add(m1)
    add(moveOn(t, h.root, { type: 'draw' }))
    const n1 = h.node(m1.id)!
    const target = turnAt(n1)
    for (const v of [0, 1, 2, 3, 4].filter((s) => s !== target).slice(0, 3)) add(voteOn(t, n1.id, v, 'skip', target))
    add(moveOn(t, n1))
    const v1 = h.node(voteNodeId(n1.id, 'skip', target))!
    add(moveOn(t, v1))
    const expected = h.tip().id

    await fc.assert(
      fc.property(fc.shuffledSubarray(evs, { minLength: evs.length, maxLength: evs.length }), (order) => {
        const b = t.history()
        for (const e of order) b.add(e)
        expect(b.tip().id).toBe(expected)
        expect(b.nodeCount()).toBe(h.nodeCount())
      }),
      { seed: 42 },
    )
  })
})
