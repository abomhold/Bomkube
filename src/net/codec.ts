// Packs a WebRTC data-channel offer or answer into a short, link-safe code.
//
// A browser's SDP for a single data channel is ~1 KB, but only a few fields
// matter: the ICE username and password, the DTLS fingerprint, the DTLS role,
// the media id and the gathered candidates. The compact format keeps just
// those and rebuilds a minimal SDP on the other side. If a browser produces
// something the compact format can't hold, the caller can fall back to the
// full format, which deflates the whole SDP.
//
// Layout (then base64url without padding):
//
//   byte 0      version (high nibble) | flags (bit 0: reply, bit 1: full SDP)
//   bytes 1..5  session id, u32 big-endian (links a reply to its request)
//   bytes 5..9  creation time, unix seconds, u32 big-endian
//   rest        compact fields, or deflated SDP
//
// No DOM imports: runs in Node for tests (needs CompressionStream, Node 18+).

import { type Addr, buildSdp, type Candidate, CodecError, type Compact, fromUtf8, parseSdp, SETUPS, utf8 } from './sdp'

export { CodecError } from './sdp'

export type Kind = 'request' | 'reply'

export interface Handshake {
  kind: Kind
  sessionId: number
  /** Unix seconds when the sender made this half. */
  created: number
  sdp: string
  /** True if the code carried the whole SDP rather than the compact fields. */
  full: boolean
}

const VERSION = 1
const FLAG_REPLY = 0b01
const FLAG_FULL = 0b10
const MAX_SDP = 64 * 1024

// ---------------------------------------------------------------------------
// Bytes

class Writer {
  private buf: number[] = []
  u8(n: number) {
    this.buf.push(n & 0xff)
  }
  u16(n: number) {
    this.buf.push((n >> 8) & 0xff, n & 0xff)
  }
  u32(n: number) {
    this.buf.push((n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff)
  }
  bytes(b: ArrayLike<number>) {
    for (let i = 0; i < b.length; i++) this.buf.push(b[i]!)
  }
  str8(s: string) {
    const b = utf8.encode(s).slice(0, 255)
    this.u8(b.length)
    this.bytes(b)
  }
  done() {
    return Uint8Array.from(this.buf)
  }
}

class Reader {
  pos = 0
  constructor(readonly buf: Uint8Array) {}
  take(n: number): Uint8Array {
    if (this.pos + n > this.buf.length) throw new CodecError('code is cut short')
    const s = this.buf.subarray(this.pos, this.pos + n)
    this.pos += n
    return s
  }
  u8() {
    return this.view(1).getUint8(0)
  }
  u16() {
    return this.view(2).getUint16(0)
  }
  u32() {
    return this.view(4).getUint32(0)
  }
  /** The next `n` bytes, big-endian, as a DataView. */
  private view(n: number) {
    const b = this.take(n)
    return new DataView(b.buffer, b.byteOffset, n)
  }
  str8() {
    try {
      return fromUtf8.decode(this.take(this.u8()))
    } catch (e) {
      if (e instanceof CodecError) throw e
      throw new CodecError('bad text in code')
    }
  }
}

const FAMS = ['v4', 'v6', 'mdns', 'other'] as const

function writeCompact(w: Writer, c: Compact) {
  w.u8(SETUPS.indexOf(c.setup))
  w.str8(c.mid)
  w.str8(c.ufrag)
  w.str8(c.pwd)
  w.bytes(c.fingerprint)
  w.u8(c.candidates.length)
  for (const cand of c.candidates) {
    w.u8(cand.typ | (FAMS.indexOf(cand.addr.fam) << 2))
    if (cand.addr.fam === 'other') w.str8(cand.addr.text)
    else w.bytes(cand.addr.bytes)
    w.u16(cand.port)
  }
}

function readCompact(r: Reader): Compact {
  const setup = SETUPS[r.u8()]
  if (!setup) throw new CodecError('bad setup role')
  const mid = r.str8()
  const ufrag = r.str8()
  const pwd = r.str8()
  const fingerprint = r.take(32).slice()
  const n = r.u8()
  const candidates: Candidate[] = []
  for (let i = 0; i < n; i++) {
    const tag = r.u8()
    const fam = FAMS[(tag >> 2) & 0b11]!
    const addr: Addr = fam === 'other' ? { fam, text: r.str8() } : { fam, bytes: r.take(fam === 'v4' ? 4 : 16).slice() }
    candidates.push({ typ: tag & 0b11, addr, port: r.u16() })
  }
  return { setup, mid, ufrag, pwd, fingerprint, candidates }
}

function toB64url(b: Uint8Array): string {
  let bin = ''
  for (const x of b) bin += String.fromCharCode(x)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new CodecError('not a valid code')
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream, limit: number) {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(stream).getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > limit) {
      await reader.cancel()
      throw new CodecError('SDP too large')
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let o = 0
  for (const c of chunks) {
    out.set(c, o)
    o += c.length
  }
  return out
}

// ---------------------------------------------------------------------------
// Public API

/**
 * Encode an SDP into a link code. With `compact`, keeps only the fields a
 * data channel needs, and throws if the SDP doesn't fit that shape.
 */
export async function encode(h: Omit<Handshake, 'full'>, compact: boolean): Promise<string> {
  const w = new Writer()
  w.u8((VERSION << 4) | (h.kind === 'reply' ? FLAG_REPLY : 0) | (compact ? 0 : FLAG_FULL))
  w.u32(h.sessionId)
  w.u32(h.created)
  if (compact) {
    writeCompact(w, parseSdp(h.sdp))
  } else {
    const raw = utf8.encode(h.sdp)
    if (raw.length > MAX_SDP) throw new CodecError('SDP too large')
    w.bytes(await pipe(raw, new CompressionStream('deflate-raw'), Number.POSITIVE_INFINITY))
  }
  return toB64url(w.done())
}

/** Decode a link code. Accepts a bare code or anything ending in `c=<code>`. */
export async function decode(input: string): Promise<Handshake> {
  let code = input.trim()
  const at = code.lastIndexOf('c=')
  if (at >= 0) code = code.slice(at + 2)
  code = code.replace(/\s+/g, '')
  const bytes = fromB64url(code)
  const r = new Reader(bytes)
  const head = r.u8()
  if (head >> 4 !== VERSION) throw new CodecError(`code version ${head >> 4} not supported`)
  const kind: Kind = head & FLAG_REPLY ? 'reply' : 'request'
  const full = (head & FLAG_FULL) !== 0
  const sessionId = r.u32()
  const created = r.u32()
  let sdp: string
  if (full) {
    let raw: Uint8Array
    try {
      raw = await pipe(bytes.subarray(r.pos), new DecompressionStream('deflate-raw'), MAX_SDP)
    } catch (e) {
      if (e instanceof CodecError) throw e
      throw new CodecError('could not unpack SDP')
    }
    try {
      sdp = fromUtf8.decode(raw)
    } catch {
      throw new CodecError('bad SDP text')
    }
  } else {
    const c = readCompact(r)
    if (r.pos !== bytes.length) throw new CodecError('extra bytes after code')
    sdp = buildSdp(c, sessionId)
  }
  return { kind, sessionId, created, sdp, full }
}
