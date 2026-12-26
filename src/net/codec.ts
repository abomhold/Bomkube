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

export class CodecError extends Error {}

const VERSION = 1
const FLAG_REPLY = 0b01
const FLAG_FULL = 0b10
const MAX_SDP = 64 * 1024

// ---------------------------------------------------------------------------
// Compact fields

const SETUPS = ['actpass', 'active', 'passive'] as const
type Setup = (typeof SETUPS)[number]
const CAND_TYPES = ['host', 'srflx', 'prflx', 'relay'] as const

type Addr =
  | { fam: 'v4'; bytes: Uint8Array } // 4 bytes
  | { fam: 'v6'; bytes: Uint8Array } // 16 bytes
  | { fam: 'mdns'; bytes: Uint8Array } // a browser's `<uuid>.local` host name, 16 bytes
  | { fam: 'other'; text: string }

interface Candidate {
  typ: number // index into CAND_TYPES
  addr: Addr
  port: number
}

export interface Compact {
  setup: Setup
  mid: string
  ufrag: string
  pwd: string
  fingerprint: Uint8Array // 32 bytes, sha-256
  candidates: Candidate[]
}

const hex2 = (b: number) => b.toString(16).padStart(2, '0')

function parseIpv4(s: string): Uint8Array | undefined {
  const parts = s.split('.')
  if (parts.length !== 4) return
  const out = new Uint8Array(4)
  for (const [i, part] of parts.entries()) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return
    const n = Number(part)
    if (n > 255) return
    out[i] = n
  }
  return out
}

function parseIpv6(s: string): Uint8Array | undefined {
  if (!/^[0-9a-fA-F:]+$/.test(s) || s.split('::').length > 2) return
  const [head, tail] = s.includes('::') ? s.split('::') : [s, undefined]
  const groups = (x: string) => (x === '' ? [] : x.split(':'))
  const h = groups(head)
  const t = tail === undefined ? [] : groups(tail)
  const fill = tail === undefined ? 0 : 8 - h.length - t.length
  if ((tail === undefined && h.length !== 8) || fill < 0 || (tail !== undefined && fill < 1)) return
  const all = [...h, ...Array(fill).fill('0'), ...t]
  const out = new Uint8Array(16)
  for (let i = 0; i < 8; i++) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(all[i])) return
    const n = Number.parseInt(all[i], 16)
    out[i * 2] = n >> 8
    out[i * 2 + 1] = n & 0xff
  }
  return out
}

/** RFC 5952 text form: lowercase, no leading zeros, longest run of 2+ zero groups as `::`. */
function formatIpv6(b: Uint8Array): string {
  const g = Array.from({ length: 8 }, (_, i) => ((b[i * 2] ?? 0) << 8) | (b[i * 2 + 1] ?? 0))
  let best = -1
  let bestLen = 0
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) {
      i++
      continue
    }
    let j = i
    while (j < 8 && g[j] === 0) j++
    if (j - i > bestLen && j - i >= 2) {
      best = i
      bestLen = j - i
    }
    i = j
  }
  const hx = (xs: number[]) => xs.map((x) => x.toString(16)).join(':')
  if (best < 0) return hx(g)
  return `${hx(g.slice(0, best))}::${hx(g.slice(best + bestLen))}`
}

function formatUuid(b: Uint8Array): string {
  let s = ''
  b.forEach((byte, i) => {
    if (i === 4 || i === 6 || i === 8 || i === 10) s += '-'
    s += hex2(byte)
  })
  return s
}

function parseUuid(s: string): Uint8Array | undefined {
  // Only the canonical lowercase form, so it round-trips exactly.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s)) return
  const hex = s.replace(/-/g, '')
  return Uint8Array.from({ length: 16 }, (_, i) => Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16))
}

function parseAddr(s: string): Addr {
  const v4 = parseIpv4(s)
  if (v4) return { fam: 'v4', bytes: v4 }
  const v6 = parseIpv6(s)
  if (v6 && formatIpv6(v6) === s) return { fam: 'v6', bytes: v6 }
  if (s.endsWith('.local')) {
    const u = parseUuid(s.slice(0, -'.local'.length))
    if (u) return { fam: 'mdns', bytes: u }
  }
  return { fam: 'other', text: s }
}

function formatAddr(a: Addr): string {
  switch (a.fam) {
    case 'v4':
      return Array.from(a.bytes).join('.')
    case 'v6':
      return formatIpv6(a.bytes)
    case 'mdns':
      return `${formatUuid(a.bytes)}.local`
    case 'other':
      return a.text
  }
}

const sameAddr = (a: Addr, b: Addr) => a.fam === b.fam && formatAddr(a) === formatAddr(b)

/** `<foundation> <component> <proto> <priority> <addr> <port> typ <type> ...` */
function parseCandidate(value: string): Candidate | undefined {
  const [, component, proto = '', , addr = '', portText = '', typKeyword, typName] = value.split(/\s+/)
  // Only component 1 over UDP is useful for a data channel.
  if (typName === undefined || component !== '1' || proto.toLowerCase() !== 'udp' || typKeyword !== 'typ') return
  if (!/^\d+$/.test(portText)) return
  const port = Number(portText)
  const typ = CAND_TYPES.indexOf(typName as (typeof CAND_TYPES)[number])
  if (port > 65535 || typ < 0) return
  return { typ, addr: parseAddr(addr), port }
}

const utf8 = new TextEncoder()
const fromUtf8 = new TextDecoder('utf-8', { fatal: true })
const byteLen = (s: string) => utf8.encode(s).length

/** `sha-256 AA:BB:...` (32 bytes). Other algorithms don't fit the compact format. */
function parseFingerprint(v: string): Uint8Array {
  const sp = v.indexOf(' ')
  if (sp < 0) throw new CodecError('bad fingerprint')
  const alg = v.slice(0, sp)
  if (alg.toLowerCase() !== 'sha-256') throw new CodecError(`fingerprint algorithm ${alg} not supported`)
  const parts = v
    .slice(sp + 1)
    .trim()
    .split(':')
  if (parts.length !== 32 || !parts.every((p) => /^[0-9a-fA-F]{2}$/.test(p))) {
    throw new CodecError('fingerprint is not 32 bytes')
  }
  return Uint8Array.from(parts.map((p) => Number.parseInt(p, 16)))
}

export function parseSdp(sdp: string): Compact {
  let setup: Setup | undefined
  let mid: string | undefined
  let ufrag: string | undefined
  let pwd: string | undefined
  let fingerprint: Uint8Array | undefined
  const candidates: Candidate[] = []
  let mediaLines = 0

  for (const raw of sdp.split('\n')) {
    const line = raw.replace(/\s+$/, '')
    if (line.startsWith('m=')) {
      mediaLines++
      if (!line.startsWith('m=application ') || !line.includes('webrtc-datachannel')) {
        throw new CodecError('only a single data-channel media section is supported')
      }
      continue
    }
    const colon = line.indexOf(':')
    if (!line.startsWith('a=') || colon < 0) continue
    const v = line.slice(colon + 1)
    switch (line.slice(2, colon)) {
      case 'setup':
        if (!(SETUPS as readonly string[]).includes(v)) throw new CodecError(`unknown setup role ${v}`)
        setup = v as Setup
        break
      case 'mid':
        mid = v
        break
      case 'ice-ufrag':
        ufrag = v
        break
      case 'ice-pwd':
        pwd = v
        break
      case 'fingerprint':
        fingerprint = parseFingerprint(v)
        break
      case 'candidate': {
        const c = parseCandidate(v)
        if (c && !candidates.some((o) => o.typ === c.typ && o.port === c.port && sameAddr(o.addr, c.addr))) {
          candidates.push(c)
        }
        break
      }
    }
  }

  if (mediaLines !== 1) throw new CodecError('expected exactly one media section')
  if (mid === undefined) throw new CodecError('no a=mid')
  if (ufrag === undefined) throw new CodecError('no a=ice-ufrag')
  if (pwd === undefined) throw new CodecError('no a=ice-pwd')
  if (!setup) throw new CodecError('no a=setup')
  if (!fingerprint) throw new CodecError('no a=fingerprint')
  for (const s of [mid, ufrag, pwd]) if (byteLen(s) > 255) throw new CodecError('field too long')
  return { setup, mid, ufrag, pwd, fingerprint, candidates: candidates.slice(0, 255) }
}

export function buildSdp(c: Compact, sessionId: number): string {
  const fp = Array.from(c.fingerprint, (b) => hex2(b).toUpperCase()).join(':')
  const lines = [
    'v=0',
    `o=- ${sessionId} 2 IN IP4 127.0.0.1`,
    's=-',
    't=0 0',
    `a=group:BUNDLE ${c.mid}`,
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
  ]
  c.candidates.forEach((cand, i) => {
    const typePref = [126, 100, 110, 0][cand.typ]!
    // Unsigned 32-bit: type preference, then local preference by order, then component 1.
    const priority = typePref * 2 ** 24 + (65535 - Math.min(i, 65535)) * 2 ** 8 + 255
    const typ = CAND_TYPES[cand.typ]
    const rel = cand.typ !== 0 ? ' raddr 0.0.0.0 rport 0' : ''
    lines.push(
      `a=candidate:${i + 1} 1 udp ${priority} ${formatAddr(cand.addr)} ${cand.port} typ ${typ}${rel} generation 0`,
    )
  })
  if (c.candidates.length) lines.push('a=end-of-candidates')
  lines.push(
    `a=ice-ufrag:${c.ufrag}`,
    `a=ice-pwd:${c.pwd}`,
    'a=ice-options:trickle',
    `a=fingerprint:sha-256 ${fp}`,
    `a=setup:${c.setup}`,
    `a=mid:${c.mid}`,
    'a=sctp-port:5000',
    'a=max-message-size:262144',
  )
  return `${lines.join('\r\n')}\r\n`
}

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
