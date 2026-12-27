import { describe, expect, it } from 'vitest'
import { signGenesis } from '../log/author'
import { engineRules } from '../log/engine-rules'
import { PeerSet } from '../peers/peer-set'
import { TestNet } from '../peers/testnet'
import { signAgain } from './again'
import { startAgain, startGame } from './start'
import { ana, type GameLog, maya, nextMove, people, playOut, roomLog, sam, tinyConfig, tinyRoom } from './testing'

const SEED = 'f'.repeat(64)
const finished = (n: number) => {
  const r = tinyRoom(n)
  playOut(r.log)
  const g = r.log.game()
  if (!g?.tip().state.result) throw new Error('not finished')
  return { ...r, game: g }
}

describe('a genesis after a finished game', () => {
  it('AC-NET-31 and AC-NET-34: waits until every seat it lists has tapped, then is the game', () => {
    const { log, game } = finished(2)
    log.add(signAgain(maya, game.game, 300))
    const next = startAgain(maya, game, [maya.pubkey, sam.pubkey], SEED, 301)
    expect(log.add(next)).toBe('new')
    expect(log.has(next.id)).toBe(true)
    expect(log.game()?.game).toBe(game.game)
    log.add(signAgain(sam, game.game, 302))
    expect(log.game()?.game).toBe(next.id)
    expect(log.game()?.root.keys).toEqual([maya.pubkey, sam.pubkey])
    expect(log.game()?.root.state.config).toEqual(tinyConfig)
  })

  it('AC-NET-31: waits while the game it follows is unfinished, and counts taps made meanwhile', () => {
    const { log, genesis } = tinyRoom(2)
    const g = log.game()!
    log.add(signAgain(maya, genesis.id, 150))
    log.add(signAgain(sam, genesis.id, 150))
    const next = signGenesis(maya, tinyConfig, [maya.pubkey, sam.pubkey], SEED, 160, genesis.id)
    expect(log.add(next)).toBe('new')
    expect(log.game()?.game).toBe(g.game)
    playOut(log)
    expect(log.game()?.game).toBe(next.id)
  })

  it('AC-NET-31: is rejected if it seats, or is signed by, a key without a seat in the finished game', () => {
    const { log, game } = finished(2)
    for (const s of [maya, sam, ana]) log.add(signAgain(s, game.game, 300))
    expect(log.add(signGenesis(maya, tinyConfig, [maya.pubkey, ana.pubkey], SEED, 301, game.game))).toBe('rejected')
    expect(log.add(signGenesis(ana, tinyConfig, [maya.pubkey, sam.pubkey], SEED, 301, game.game))).toBe('rejected')
    expect(log.taps(game.game)).toEqual([maya.pubkey, sam.pubkey])
  })

  it('AC-NET-34: before everyone is in, only a seat that has tapped starts, with seats that have tapped', () => {
    const { log, game } = finished(3)
    log.add(signAgain(maya, game.game, 300))
    log.add(signAgain(sam, game.game, 300))
    const withAna = signGenesis(maya, tinyConfig, [maya.pubkey, sam.pubkey, ana.pubkey], SEED, 301, game.game)
    const byAna = signGenesis(ana, tinyConfig, [maya.pubkey, sam.pubkey], SEED, 301, game.game)
    log.add(withAna)
    log.add(byAna)
    expect(log.game()?.game).toBe(game.game)
    const two = startAgain(sam, game, log.taps(game.game), SEED, 302)
    log.add(two)
    expect(log.game()?.game).toBe(two.id)
    expect(log.game()?.root.keys).toEqual([maya.pubkey, sam.pubkey])
    expect(() => startAgain(ana, game, log.taps(game.game), SEED, 303)).toThrow()
    expect(() => startAgain(maya, game, [maya.pubkey], SEED, 303)).toThrow()
  })

  it('AC-NET-32: of two geneses after the same game, every peer follows the lower ID', () => {
    const a = finished(2)
    const b = tinyRoom(2)
    for (const e of a.log.all()) b.log.add(e)
    const taps = [signAgain(maya, a.game.game, 300), signAgain(sam, a.game.game, 300)]
    const x = startAgain(maya, a.game, [maya.pubkey, sam.pubkey], SEED, 301)
    const y = startAgain(sam, a.game, [maya.pubkey, sam.pubkey], 'a'.repeat(64), 301)
    const low = x.id < y.id ? x : y
    for (const e of [...taps, x, y]) a.log.add(e)
    for (const e of [y, x, ...taps]) b.log.add(e)
    expect(a.log.game()?.game).toBe(low.id)
    expect(b.log.game()?.game).toBe(low.id)
  })

  it("a later Start in the lobby begins a new run, and the room's game is the newest in it", () => {
    const { log, game } = finished(2)
    const fresh = startGame(maya, log.members(), 0, SEED, 400)
    log.add(fresh)
    expect(log.game()?.game).toBe(fresh.id)
    expect(log.games().map((g) => g.game)).toEqual([fresh.id])
    // A genesis after the game the run left behind is accepted but not followed.
    log.add(signAgain(maya, game.game, 401))
    log.add(signAgain(sam, game.game, 401))
    log.add(startAgain(maya, game, [maya.pubkey, sam.pubkey], SEED, 402))
    expect(log.game()?.game).toBe(fresh.id)
  })

  it('a tap counts only from a seat of the finished game', () => {
    const { log, game } = finished(2)
    log.add(signAgain(ana, game.game, 300))
    log.add(signAgain(sam, game.game, 300))
    log.add(signAgain(sam, game.game, 301))
    expect(log.taps(game.game)).toEqual([sam.pubkey])
  })
})

/** Peers on the in-memory network, each with its own room log. */
function room(n: number) {
  const net = new TestNet(11)
  const base = tinyRoom(n)
  const peers = people.slice(0, n).map((p) => {
    const log: GameLog = roomLog()
    for (const e of base.log.all()) log.add(e)
    const set = new PeerSet({
      secret: new Uint8Array(16).fill(8),
      key: p.signer.pubkey,
      store: log,
      dialer: net.dialer(p.signer.pubkey),
      timer: net.clock,
    })
    net.register(set)
    return { ...p, log, set }
  })
  for (let i = 1; i < n; i++) net.link(peers[i]!.signer.pubkey, peers[0]!.signer.pubkey)
  net.run(30_000)
  /** Each move is made and sent by the owner of the seat on turn, on its own copy. */
  const playGame = () => {
    for (let i = 0; i < 200; i++) {
      const anyLog = peers[0]!.log
      const tip = anyLog.game()!.tip()
      const seat = engineRules.seatOnTurn(tip.state)
      if (seat === null) return
      const owner = peers.find((p) => p.signer.pubkey === tip.keys[seat])!
      const e = nextMove(owner.log, 500 + i)
      if (!e) throw new Error('no move')
      owner.set.publish(e)
      net.run(1_000)
    }
    throw new Error('the game did not end')
  }
  return { net, peers, playGame }
}

describe('playing again over open connections', () => {
  it('AC-NET-33: the next game starts on every device with no new handshake', () => {
    const { net, peers, playGame } = room(3)
    playGame()
    const manual = net.manual
    const done = peers[0]!.log.game()!
    for (const p of peers) p.set.publish(signAgain(p.signer, done.game, 600))
    net.run(2_000)
    const next = startAgain(peers[1]!.signer, peers[1]!.log.game()!, peers[1]!.log.taps(done.game), SEED, 601)
    peers[1]!.set.publish(next)
    net.run(2_000)
    for (const p of peers) expect(p.log.game()?.game).toBe(next.id)
    expect(net.manual).toBe(manual)
  })

  it('AC-NET-35: a seat that was away at the start syncs on rejoining and its moves are accepted', () => {
    const { net, peers, playGame } = room(3)
    playGame()
    const done = peers[0]!.log.game()!
    for (const p of peers) p.set.publish(signAgain(p.signer, done.game, 600))
    net.run(2_000)
    const away = peers[2]!
    net.cut([away.signer.pubkey])
    const next = startAgain(maya, peers[0]!.log.game()!, peers[0]!.log.taps(done.game), SEED, 601)
    peers[0]!.set.publish(next)
    net.run(2_000)
    expect(away.log.game()?.game).toBe(done.game)

    net.link(away.signer.pubkey, peers[1]!.signer.pubkey)
    net.run(5_000)
    expect(away.log.game()?.game).toBe(next.id)
    // Play until it is the away seat's turn, then it moves.
    for (let i = 0; i < 10; i++) {
      const tip = peers[0]!.log.game()!.tip()
      const seat = engineRules.seatOnTurn(tip.state)
      if (seat === null) throw new Error('ended first')
      const owner = peers.find((p) => p.signer.pubkey === tip.keys[seat])!
      const e = nextMove(owner.log, 700 + i)!
      owner.set.publish(e)
      net.run(1_000)
      if (owner === away) {
        expect(peers[0]!.log.game()!.hasEvent(e.id)).toBe(true)
        expect(peers[0]!.log.game()!.tip().id).toBe(e.id)
        return
      }
    }
    throw new Error('the away seat never came on turn')
  })
})
