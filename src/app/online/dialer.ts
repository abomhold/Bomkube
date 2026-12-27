// The WebRTC side of joining and introductions (docs/net.md, "The browser shell"): makes request
// codes, answers them, and accepts welcomes, with the codes from src/net/codec.ts. Each connection
// is one RTCPeerConnection with one data channel; when it opens, `onOpen` hands it to the shell.

import { decode, encode, type Kind } from '../../net/codec'
import type { Dialer } from '../../net/peers/peer-set'
import { gathered, type Log, newPeer } from './rtc'

/** An introduction's connection that hasn't opened by then is closed. */
export const INTRO_OPEN_MS = 30_000
/** How long a join request made by hand stays good. */
export const REQUEST_MS = 10 * 60_000
const GATHER_MS = 5000

export interface Opened {
  channel: RTCDataChannel
  pc: RTCPeerConnection
  sessionId: number
  /** The key an introduction expects on the other end; unset for a manual join. */
  expect?: string | undefined
}

interface Mine {
  pc: RTCPeerConnection
  to: string | undefined
  accepted: boolean
}

async function makeCode(kind: Kind, sessionId: number, sdp: string, log: Log): Promise<string> {
  const h = { kind, sessionId, created: Math.floor(Date.now() / 1000), sdp }
  try {
    return await encode(h, true)
  } catch (e) {
    log(`compact code failed (${(e as Error).message}); using a full code`)
    return encode(h, false)
  }
}

export class RtcDialer implements Dialer {
  /** Requests this tab made, by session ID, until their channel opens or they run out. */
  private readonly mine = new Map<number, Mine>()
  private readonly all = new Set<RTCPeerConnection>()

  constructor(
    private readonly onOpen: (o: Opened) => void,
    private readonly stun: string[],
    private readonly log: Log = () => {},
  ) {}

  // The peer set's introductions.
  request(to: string, done: (code: string) => void): void {
    void this.makeRequest(to, INTRO_OPEN_MS).then((r) => r && done(r.code))
  }
  answer(from: string, code: string, done: (welcome: string) => void): void {
    void this.answerRequest(code, from, INTRO_OPEN_MS).then((w) => w && done(w))
  }
  accept(to: string, welcome: string): void {
    void this.acceptWelcome(welcome, to)
  }

  /** A request code for `to` (an introduction), or for anyone (a manual join request). */
  async makeRequest(to?: string, life = REQUEST_MS): Promise<{ code: string; sessionId: number } | null> {
    const pc = this.peer('request', life)
    const channel = pc.createDataChannel('bomkube', { ordered: true })
    const sessionId = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0
    this.mine.set(sessionId, { pc, to, accepted: false })
    this.watch(channel, { pc, sessionId, expect: to })
    try {
      await pc.setLocalDescription(await pc.createOffer())
      await gathered(pc, GATHER_MS)
      const sdp = pc.localDescription?.sdp
      if (!sdp || pc.signalingState === 'closed') return null
      return { code: await makeCode('request', sessionId, sdp, this.log), sessionId }
    } catch (e) {
      this.log(`making a request failed: ${(e as Error).message}`)
      pc.close()
      return null
    }
  }

  /** The welcome code answering a request code, or null if it isn't one. */
  async answerRequest(code: string, from?: string, life = REQUEST_MS): Promise<string | null> {
    let h: Awaited<ReturnType<typeof decode>>
    try {
      h = await decode(code)
    } catch {
      return null
    }
    if (h.kind !== 'request' || this.mine.has(h.sessionId)) return null
    const pc = this.peer('answer', life)
    pc.ondatachannel = (e) => this.watch(e.channel, { pc, sessionId: h.sessionId, expect: from })
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: h.sdp })
      await pc.setLocalDescription(await pc.createAnswer())
      await gathered(pc, GATHER_MS)
      const sdp = pc.localDescription?.sdp
      if (!sdp || pc.signalingState === 'closed') return null
      return await makeCode('reply', h.sessionId, sdp, this.log)
    } catch (e) {
      this.log(`answering a request failed: ${(e as Error).message}`)
      pc.close()
      return null
    }
  }

  /** Finishes a request this tab made. False if the code isn't a welcome for one of them. */
  async acceptWelcome(code: string, to?: string): Promise<boolean> {
    let h: Awaited<ReturnType<typeof decode>>
    try {
      h = await decode(code)
    } catch {
      return false
    }
    const m = this.mine.get(h.sessionId)
    if (h.kind !== 'reply' || !m || m.to !== to || m.accepted) return false
    m.accepted = true
    try {
      await m.pc.setRemoteDescription({ type: 'answer', sdp: h.sdp })
      return true
    } catch (e) {
      this.log(`accepting a welcome failed: ${(e as Error).message}`)
      m.pc.close()
      return false
    }
  }

  /** Requests made by hand that are still waiting for a welcome. */
  closeRequest(sessionId: number): void {
    const m = this.mine.get(sessionId)
    if (m && !m.accepted) m.pc.close()
    this.mine.delete(sessionId)
  }

  closeAll(): void {
    for (const pc of this.all) pc.close()
    this.all.clear()
    this.mine.clear()
  }

  private peer(label: string, life: number): RTCPeerConnection {
    const pc = newPeer(this.stun, this.log, label)
    this.all.add(pc)
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'closed' || pc.connectionState === 'failed') this.all.delete(pc)
    })
    // Not open in time: close it, so a stale request or introduction holds nothing.
    setTimeout(() => {
      if (pc.connectionState !== 'connected') pc.close()
    }, life)
    return pc
  }

  private watch(channel: RTCDataChannel, o: Omit<Opened, 'channel'>): void {
    const open = () => {
      for (const [id, m] of this.mine) if (m.pc === o.pc) this.mine.delete(id)
      this.onOpen({ ...o, channel })
    }
    if (channel.readyState === 'open') open()
    else channel.addEventListener('open', open, { once: true })
  }
}
