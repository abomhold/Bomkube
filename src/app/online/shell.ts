// The room shell (docs/net.md, "The browser shell"): one per tab that holds the room's Web Lock.
// It owns the peer set and the WebRTC connections, answers links handed over from new tabs, and
// keeps the state the room screens show. The room's events are in RoomData. Browser only; the
// rules it runs are in src/net.

import { bytesToHex } from '@noble/hashes/utils.js'
import type { Config } from '../../engine'
import { type CloseReason, PeerSet } from '../../net/peers/peer-set'
import { formatRoomLink, parseRoomLink, type RoomRef, roomCode } from '../../net/room/room'
import { type Opened, REQUEST_MS, RtcDialer } from './dialer'
import { broadcastBus, HandoffServer, roomChannel } from './handoff'
import { roomDisk } from './idb'
import { browserRandom, masterSecret, roomSigner, savedName } from './identity'
import { RoomData } from './room-data'
import { DEFAULT_STUN } from './rtc'
import type { NetworkSource } from './source'

export type Phase = 'ask' | 'waiting' | 'lobby' | 'game'

export interface RoomMember {
  key: string
  name: string
  connected: boolean
}

export interface RoomState {
  phase: Phase
  /** The four-character room code. */
  code: string
  me: string
  creator: boolean
  /** Keys of the peers connected directly, sorted. */
  peers: readonly string[]
  /** This tab's join request, while it is waiting to be let in. */
  request: { code: string; expiresAt: number } | null
  /** A join request this tab answered itself, to show the welcome link to send. */
  letIn: { name: string; link: string } | null
  notice: string | null
  /** Everyone who has joined, in join order. */
  members: readonly RoomMember[]
  /** The creator's choice in the lobby. */
  openingPoints: number
  /** The room's game, so the game screen is rebuilt when the next one starts. */
  gameId: string | null
  /** Back to lobby was tapped on this game's result. */
  lobbyAfter: string | null
  /** Start in the lobby may begin a game now. */
  canStart: boolean
}

const VERSION_NOTICE = 'This friend has a different version of the game'

/** Config fields from `bomkube:test-config` (the browser tests' tiny deck); {} if unset or invalid. */
function testConfig(): Partial<Config> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem('bomkube:test-config') ?? 'null')
    if (typeof v !== 'object' || v === null) return {}
    const out: Record<string, number> = {}
    for (const k of ['colours', 'maxValue', 'copies', 'jokers', 'handSize', 'openingPoints'] as const) {
      const x = (v as Record<string, unknown>)[k]
      if (typeof x === 'number' && Number.isInteger(x) && x >= 0) out[k] = x
    }
    return out as Partial<Config>
  } catch {
    return {}
  }
}

/** The STUN servers: the default list, or a JSON list in `bomkube:stun` (the browser tests set `[]`). */
function stunServers(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem('bomkube:stun') ?? 'null')
    if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v
  } catch {}
  return DEFAULT_STUN
}

/** A full link (origin and page) for a fragment. */
export const linkTo = (fragment: string) => `${location.origin}${location.pathname}#${fragment}`

/** Takes the room's Web Lock if it is free; resolves to its release, or null if another tab holds it. */
function takeLock(name: string): Promise<(() => void) | null> {
  if (!('locks' in navigator)) return Promise.resolve(() => {})
  return new Promise((resolve) => {
    void navigator.locks.request(name, { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve(null)
        return
      }
      return new Promise<void>((release) => {
        resolve(release)
      })
    })
  })
}

export class RoomShell {
  state: RoomState
  private readonly listeners = new Set<() => void>()
  private readonly peerSet: PeerSet
  private readonly dialer: RtcDialer
  private readonly handoff: HandoffServer
  private requestSession: number | null = null
  private requesting: Promise<void> = Promise.resolve()
  private connectedOnce = false

  private constructor(
    readonly room: RoomRef,
    private readonly release: () => void,
    private readonly data: RoomData,
  ) {
    const me = data.signer.pubkey
    const code = roomCode(room.secret)
    const creator = me === room.creator
    this.state = {
      phase: creator ? 'lobby' : 'ask',
      code,
      me,
      creator,
      peers: [],
      request: null,
      letIn: null,
      notice: null,
      members: [],
      openingPoints: 30,
      gameId: null,
      lobbyAfter: null,
      canStart: false,
    }
    this.dialer = new RtcDialer((o) => this.opened(o), stunServers())
    this.peerSet = new PeerSet({
      secret: room.secret,
      key: me,
      store: data.store,
      dialer: this.dialer,
      timer: { after: (ms, fn) => void setTimeout(fn, ms) },
      onClose: (_peer, reason) => this.closedFor(reason),
      onChange: () => this.peersChanged(),
    })
    this.handoff = new HandoffServer(broadcastBus(roomChannel(code)), localStorage, bytesToHex(room.secret), {
      request: (c, name, late) => this.answerRequest(c, name, late),
      welcome: (c) => this.acceptWelcome(c),
    })
    window.addEventListener('storage', this.check)
    document.addEventListener('visibilitychange', this.check)
    this.handoff.check()
    data.log.subscribe(() => this.roomChanged())
    this.roomChanged()
    this.join(savedName(localStorage))
    if (this.state.phase === 'ask') void this.makeRequest()
  }

  /** The shell for this room, if this tab can be the room tab. One per tab: later calls share it. */
  static open(room: RoomRef): Promise<RoomShell | null> {
    const key = bytesToHex(room.secret)
    if (current?.key !== key) {
      void current?.shell.then((s) => s?.close())
      current = {
        key,
        shell: takeLock(`bomkube-room-${roomCode(room.secret)}`).then(async (release) => {
          if (!release) return null
          const signer = roomSigner(masterSecret(localStorage, browserRandom), room.secret)
          return new RoomShell(room, release, await RoomData.load(room, signer, roomDisk(room.secret)))
        }),
      }
    }
    return current.shell
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  getState = (): RoomState => this.state

  /** The link to this room, to invite people. */
  roomLink(): string {
    return linkTo(formatRoomLink(this.room))
  }

  /** The join request link, with the name as it is now. */
  requestLink(name: string): string | null {
    const r = this.state.request
    return r ? linkTo(formatRoomLink(this.room, { kind: 'request', code: r.code, name })) : null
  }

  /** Makes a fresh join request (and drops the old one). */
  makeRequest(): Promise<void> {
    this.requesting = this.newRequest()
    return this.requesting
  }

  /** Resolves when the join request being made is ready (or failed). */
  requestReady(): Promise<void> {
    return this.requesting
  }

  private async newRequest(): Promise<void> {
    if (this.requestSession !== null) this.dialer.closeRequest(this.requestSession)
    this.requestSession = null
    this.set({ request: null })
    const made = await this.dialer.makeRequest()
    if (!made) {
      this.set({ notice: "Couldn't make a join request. Reload the page to try again." })
      return
    }
    this.requestSession = made.sessionId
    this.set({ request: { code: made.code, expiresAt: Date.now() + REQUEST_MS } })
  }

  /** The joiner sent their request, under this name: now they wait. */
  requestSent(name: string): void {
    this.join(name)
    if (this.state.phase === 'ask') this.set({ phase: 'waiting' })
  }

  /** Signs a join under this name if it is new. */
  join(name: string): void {
    this.data.join(name, (e) => this.peerSet.publish(e))
  }

  setOpeningPoints(points: number): void {
    this.set({ openingPoints: points })
  }

  /** The creator's Start. */
  start(): void {
    if (this.state.creator)
      this.data.start(this.state.openingPoints, browserRandom, (e) => this.peerSet.publish(e), testConfig())
  }

  /** Back to lobby on the result: the lobby until the room's next game starts. */
  backToLobby(): void {
    this.set({ lobbyAfter: this.state.gameId })
    this.roomChanged()
  }

  /** The game's rules, for the screen's own checks. */
  gameConfig() {
    const g = this.data.log.game()
    if (!g) throw new Error('the room has no game yet')
    return g.root.state.config
  }

  /** The game's GameSource, once the room has a game. */
  gameSource(): NetworkSource | null {
    return this.data.gameSource(
      () => this.peerSet.peers(),
      (e) => this.peerSet.publish(e),
    )
  }

  /** A pasted link (or code) from the waiting screen. */
  async paste(text: string): Promise<boolean> {
    const fragment = text.trim().replace(/^[^#]*#/, '')
    const link = parseRoomLink(fragment)
    const ok =
      link?.step?.kind === 'welcome' &&
      bytesToHex(link.room.secret) === bytesToHex(this.room.secret) &&
      (await this.acceptWelcome(link.step.code))
    if (!ok) this.set({ notice: "That isn't a welcome link for this room." })
    return ok
  }

  /** Answers a join request; resolves to the welcome code. `late`: show the welcome link here. */
  async answerRequest(code: string, name: string, late: boolean): Promise<string | null> {
    const welcome = await this.dialer.answerRequest(code)
    if (welcome === null) {
      this.set({ notice: 'That join request has run out. Ask for a new one.' })
      return null
    }
    if (late) this.showLetIn(name, welcome)
    return welcome
  }

  showLetIn(name: string, welcome: string): void {
    this.set({
      letIn: { name: name || 'Someone', link: linkTo(formatRoomLink(this.room, { kind: 'welcome', code: welcome })) },
    })
  }

  dismissLetIn(): void {
    this.set({ letIn: null })
  }

  dismissNotice(): void {
    this.set({ notice: null })
  }

  acceptWelcome(code: string): Promise<boolean> {
    return this.dialer.acceptWelcome(code)
  }

  close(): void {
    window.removeEventListener('storage', this.check)
    document.removeEventListener('visibilitychange', this.check)
    this.handoff.close()
    this.dialer.closeAll()
    this.release()
  }

  private check = () => {
    if (document.visibilityState === 'visible') this.handoff.check()
  }

  private opened(o: Opened): void {
    const ch = o.channel
    const handle = this.peerSet.connect(
      {
        send: (raw) => {
          if (ch.readyState === 'open') ch.send(raw)
        },
        close: () => {
          ch.close()
          o.pc.close()
        },
      },
      o.sessionId,
      o.expect,
    )
    ch.addEventListener('message', (e) => {
      if (typeof e.data === 'string') handle.receive(e.data)
    })
    ch.addEventListener('close', () => {
      handle.closed()
      o.pc.close()
    })
    o.pc.addEventListener('connectionstatechange', () => {
      if (o.pc.connectionState === 'failed' || o.pc.connectionState === 'closed') handle.closed()
    })
  }

  private peersChanged(): void {
    const peers = this.peerSet.peers()
    const grew = peers.length > this.state.peers.length
    if (peers.length > 0 && !this.connectedOnce) {
      this.connectedOnce = true
      this.requestSession = null
    }
    this.data.peersChanged()
    this.set({
      peers,
      request: this.connectedOnce ? null : this.state.request,
      letIn: grew ? null : this.state.letIn,
    })
    this.roomChanged()
  }

  /** The room log or the connections changed: members, and which screen to show. */
  private roomChanged(): void {
    const connected = new Set([this.state.me, ...this.peerSet.peers()])
    const members = this.data.log.members().map((m) => ({ key: m.key, name: m.name, connected: connected.has(m.key) }))
    const gameId = this.data.gameId()
    const lobbyAfter = this.state.lobbyAfter === gameId ? this.state.lobbyAfter : null
    const game = lobbyAfter ? 'none' : this.data.game()
    const phase: Phase =
      game === 'seated' || (game === 'watching' && this.connectedOnce)
        ? 'game'
        : this.connectedOnce || this.state.creator
          ? 'lobby'
          : this.state.phase === 'game' || this.state.phase === 'lobby'
            ? 'ask'
            : this.state.phase
    this.set({ members, phase, gameId, lobbyAfter, canStart: this.data.canStart() })
  }

  private closedFor(reason: CloseReason): void {
    if (reason === 'other-version') this.set({ notice: VERSION_NOTICE })
  }

  private set(patch: Partial<RoomState>): void {
    this.state = { ...this.state, ...patch }
    for (const fn of this.listeners) fn()
  }
}

let current: { key: string; shell: Promise<RoomShell | null> } | undefined
