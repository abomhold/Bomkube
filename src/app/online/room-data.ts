// What a room tab keeps (net.md, "The room log"): the room log, loaded from IndexedDB and written
// back as events arrive; this browser's join, the creator's Start, and the game's GameSource.

import { bytesToHex } from '@noble/hashes/utils.js'
import type { Config, GameState } from '../../engine'
import { signJoin } from '../../net/game/join'
import { RoomLog } from '../../net/game/room-log'
import { startGame } from '../../net/game/start'
import { engineRules, type PlayerMove } from '../../net/log/engine-rules'
import { nostrCrypto, parseEvent, type SignedEvent, type Signer } from '../../net/log/event'
import type { EventStore } from '../../net/peers/store'
import { cutName, type RoomRef } from '../../net/room/room'
import type { EventDisk } from './idb'
import type { Random } from './identity'
import { createNetworkSource, type NetworkSource } from './source'

export type GameLog = RoomLog<Config, GameState, PlayerMove>

const nowSec = () => Math.floor(Date.now() / 1000)

export class RoomData {
  readonly log: GameLog
  /** The store the peer set syncs: the room log, writing every new event to disk. */
  readonly store: EventStore
  private source: NetworkSource | null = null

  private constructor(
    readonly room: RoomRef,
    readonly signer: Signer,
    private readonly disk: EventDisk,
  ) {
    this.log = new RoomLog(engineRules, nostrCrypto, room.creator)
    const log = this.log
    this.store = {
      add(raw) {
        const r = log.add(raw)
        const e = r === 'new' ? parseEvent(raw) : null
        if (e) void disk.save(e)
        return r
      },
      has: (id) => log.has(id),
      all: () => log.all(),
      tip: () => log.tip(),
    }
  }

  /** The room as stored, before any connection opens. */
  static async load(room: RoomRef, signer: Signer, disk: EventDisk): Promise<RoomData> {
    const data = new RoomData(room, signer, disk)
    for (const e of await disk.load()) data.log.add(e)
    return data
  }

  /** This browser's name in the room, from its latest join. */
  myName(): string | null {
    return this.log.members().find((m) => m.key === this.signer.pubkey)?.name ?? null
  }

  /** Signs a join if the name is new; stored, then sent. */
  join(name: string, publish: (e: SignedEvent) => void): void {
    const n = cutName(name)
    if (n === '' || n === this.myName()) return
    const e = signJoin(this.signer, n, nowSec())
    void this.disk.save(e).then(() => publish(e))
  }

  /** The room's game is finished, or there is none: Start in the lobby may begin a new one. */
  canStart(): boolean {
    const g = this.log.game()
    return (!g || this.log.finished(g)) && this.log.members().length >= 2
  }

  /** The creator's Start. `override` replaces fields of the lobby's config (the browser tests' tiny deck). */
  start(
    openingPoints: number,
    random: Random,
    publish: (e: SignedEvent) => void,
    override: Partial<Config> = {},
  ): void {
    if (!this.canStart()) return
    const g = startGame(this.signer, this.log.members(), openingPoints, bytesToHex(random(32)), nowSec(), override)
    void this.disk.save(g).then(() => publish(g))
  }

  /** Whether the room has a game, and whether it seats this browser. */
  game(): 'none' | 'seated' | 'watching' {
    const g = this.log.game()
    if (!g) return 'none'
    return g.root.keys.includes(this.signer.pubkey) ? 'seated' : 'watching'
  }

  /** The ID of the room's game, or null. */
  gameId(): string | null {
    return this.log.game()?.game ?? null
  }

  /** The game's GameSource, made once the room has a game. */
  gameSource(connected: () => readonly string[], publish: (e: SignedEvent) => void): NetworkSource | null {
    if (!this.log.game()) return null
    this.source ??= createNetworkSource({
      log: this.log,
      signer: this.signer,
      roomSecret: this.room.secret,
      connected,
      save: (e) => this.disk.save(e),
      publish,
      now: Date.now,
    })
    return this.source
  }

  /** Tell the game screen the connected peers changed. */
  peersChanged(): void {
    this.source?.refresh()
  }
}
