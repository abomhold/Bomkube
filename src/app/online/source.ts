// The network GameSource (net.md, "The network GameSource"): the room's game, from the room log and
// the engine, as the GameSnapshot the game screen reads; and the player's moves, checked, signed,
// stored, then sent. Pure: storage, sending and the clock are passed in, so it runs in Node tests.

import { bytesToHex } from '@noble/hashes/utils.js'
import { type Config, type GameState, playerView, poolSize, seatOnTurn } from '../../engine'
import { describeMove } from '../../local/game'
import type { RoomLog } from '../../net/game/room-log'
import { signMove } from '../../net/log/author'
import { parseContent } from '../../net/log/content'
import { engineRules, type PlayerMove } from '../../net/log/engine-rules'
import type { SignedEvent, Signer } from '../../net/log/event'
import type { History, LogNode } from '../../net/log/history'
import { roomCode } from '../../net/room/room'
import type { GameSnapshot, GameSource, HistoryEntry, Seat } from '../../ui/contract'

type Log = RoomLog<Config, GameState, PlayerMove>
type Game = History<Config, GameState, PlayerMove>

export interface NetworkSourceOptions {
  log: Log
  signer: Signer
  roomSecret: Uint8Array
  /** Keys of the peers connected now. */
  connected(): readonly string[]
  /** Writes this player's own event to storage; the move is sent only once this resolves. */
  save(e: SignedEvent): Promise<void>
  /** Adds the event to the log and sends it to every peer (the peer set's publish). */
  publish(e: SignedEvent): void
  now(): number
}

export interface NetworkSource extends GameSource {
  /** Rebuilds the snapshot, e.g. when the connected peers change. */
  refresh(): void
  close(): void
}

const shortName = (key: string) => `Player ${key.slice(0, 4).toUpperCase()}`

function entries(game: Game, chain: readonly LogNode<GameState>[], seats: number): HistoryEntry[] {
  const conflicts = new Set(game.equivocations().map((q) => `${q.prev}|${q.seat}`))
  const out: HistoryEntry[] = []
  for (let i = 1; i < chain.length; i++) {
    const node = chain[i]!
    const before = chain[i - 1]!.state
    const seat = node.seat ?? 0
    let action: HistoryEntry['action'] | null = null
    if (node.kind === 'move' && node.event) {
      const c = parseContent(node.event.content)
      const move = c?.t === 'move' ? engineRules.parseMove(c.move) : null
      if (move) action = describeMove(before, node.state, move, seat)
    } else if (node.vote?.kind === 'skip') action = { kind: 'skipped' }
    else if (node.vote?.kind === 'drop') action = { kind: 'dropped' }
    if (!action) continue
    // Settled once a majority of seats has signed this move or one built on it (net.md, "Simulator findings").
    const signers = new Set<Seat>()
    for (let j = i; j < chain.length; j++)
      if (chain[j]!.kind === 'move' && chain[j]!.seat !== null) signers.add(chain[j]!.seat!)
    out.push({
      turnNo: node.state.turnNo,
      seat,
      action,
      settled: signers.size * 2 > seats,
      conflict: node.kind === 'move' && conflicts.has(`${node.parent}|${seat}`),
      table: node.state.table,
    })
  }
  return out
}

export function createNetworkSource(o: NetworkSourceOptions): NetworkSource {
  const listeners = new Set<() => void>()
  const tipSeen = new Map<string, number>()
  const secretHex = bytesToHex(o.roomSecret)
  const code = roomCode(o.roomSecret)
  let sending = false

  const game = (): Game => {
    const g = o.log.game()
    if (!g) throw new Error('the room has no game yet')
    return g
  }

  function build(): GameSnapshot {
    const g = game()
    const tip = g.tip()
    const state = tip.state
    const c = state.config
    const keys = tip.keys
    const you = keys.indexOf(o.signer.pubkey)
    if (!tipSeen.has(tip.id)) tipSeen.set(tip.id, o.now())
    const names = new Map(o.log.members().map((m) => [m.key, m.name]))
    const connected = new Set(o.connected())
    const noOpening = c.openingPoints === 0
    return {
      deck: { colours: c.colours, maxValue: c.maxValue, copies: c.copies, jokers: c.jokers },
      roomSecret: secretHex,
      roomCode: code,
      you,
      order: state.order,
      players: keys.map((key, seat) => ({
        seat,
        name: names.get(key) ?? shortName(key),
        tileCount: state.racks[seat]?.length ?? 0,
        opened: noOpening || state.opened[seat] === true,
        presence: key === o.signer.pubkey || connected.has(key) ? { kind: 'online' } : { kind: 'away' },
        active: state.active[seat] === true,
      })),
      turn: { seat: seatOnTurn(state), deadline: null, startedAt: tipSeen.get(tip.id) ?? 0, seen: true },
      pace: 'live',
      table: state.table,
      rack: you >= 0 ? playerView(state, you).rack : [],
      poolCount: poolSize(state),
      openingPoints: c.openingPoints,
      sync: {
        state: connected.size > 0 ? 'synced' : 'offline',
        peers: [...connected].map((key) => ({ name: names.get(key) ?? shortName(key), state: 'connected' as const })),
      },
      sending,
      notices: [],
      history: entries(g, g.chain(), keys.length),
      chat: [],
      result: state.result ?? null,
    }
  }

  let snap = build()
  const refresh = () => {
    snap = build()
    for (const fn of [...listeners]) fn()
  }
  const stop = o.log.subscribe(refresh)

  function move(m: PlayerMove): void {
    if (sending) return
    const g = game()
    const tip = g.tip()
    if (engineRules.seatOnTurn(tip.state) !== tip.keys.indexOf(o.signer.pubkey)) return
    const e = signMove(engineRules, o.signer, g.game, tip, m, Math.floor(o.now() / 1000))
    if ('error' in e) return
    sending = true
    refresh()
    void o.save(e).then(() => {
      sending = false
      o.publish(e)
      refresh()
    })
  }

  return {
    getSnapshot: () => snap,
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    play: (table) => move({ type: 'play', table }),
    draw: () => move({ type: 'draw' }),
    vote() {},
    dismiss() {},
    chat() {},
    refresh,
    close: stop,
  }
}
