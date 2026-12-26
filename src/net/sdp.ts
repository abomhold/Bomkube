// Reads the few fields of a WebRTC data-channel SDP that a link code keeps, and rebuilds a minimal
// SDP from them. The binary layout and the public encode/decode are in codec.ts.
//
// No DOM imports: runs in Node for tests.

export class CodecError extends Error {}

export const SETUPS = ['actpass', 'active', 'passive'] as const
export type Setup = (typeof SETUPS)[number]
const CAND_TYPES = ['host', 'srflx', 'prflx', 'relay'] as const

export type Addr =
  | { fam: 'v4'; bytes: Uint8Array } // 4 bytes
  | { fam: 'v6'; bytes: Uint8Array } // 16 bytes
  | { fam: 'mdns'; bytes: Uint8Array } // a browser's `<uuid>.local` host name, 16 bytes
  | { fam: 'other'; text: string }

export interface Candidate {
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

export const utf8 = new TextEncoder()
export const fromUtf8 = new TextDecoder('utf-8', { fatal: true })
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
