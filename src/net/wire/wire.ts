// Messages between two peers over a data channel, and the guard that checks them on arrival.
// Rules: docs/net.md, "The first online build" › "Wire messages".
//
// Only the envelope is checked here. Events inside an `events` message stay `unknown` until the
// log checks them (History.add), so nothing a peer sends is trusted before that.

import { z } from 'zod'

export const WIRE_VERSION = 1
export const MAX_WIRE_BYTES = 64 * 1024
export const MAX_BATCH_EVENTS = 32
export const MAX_HAVE_IDS = 900
const MAX_PEERS = 32
const MAX_INTRO_CODE = 4096
const STRIKES = 3

const hex64 = z.string().regex(/^[0-9a-f]{64}$/)

const hello = z.strictObject({
  t: z.literal('hello'),
  v: z.literal(WIRE_VERSION),
  key: hex64,
  proof: hex64,
  tip: hex64.nullable(),
  peers: z.array(hex64).max(MAX_PEERS),
})
const have = z.strictObject({ t: z.literal('have'), ids: z.array(hex64).max(MAX_HAVE_IDS), more: z.boolean() })
const events = z.strictObject({ t: z.literal('events'), events: z.array(z.unknown()).min(1).max(MAX_BATCH_EVENTS) })
const intro = z.strictObject({
  t: z.literal('intro'),
  to: hex64,
  from: hex64,
  step: z.enum(['request', 'welcome']),
  code: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/)
    .max(MAX_INTRO_CODE),
})

const message = z.discriminatedUnion('t', [hello, have, events, intro])

export type WireMessage = z.infer<typeof message>
export type DropReason = 'too-large' | 'bad-json' | 'bad-shape' | 'other-version'
export type ParseResult =
  | { ok: true; msg: WireMessage }
  | { ok: false; reason: Exclude<DropReason, 'other-version'> }
  | { ok: false; reason: 'other-version'; version: number }

const utf8 = new TextEncoder()

export function encodeWire(msg: WireMessage): string {
  return JSON.stringify(msg)
}

export function parseWire(raw: string): ParseResult {
  // A string never has more characters than UTF-8 bytes, so the cheap check goes first.
  if (raw.length > MAX_WIRE_BYTES || utf8.encode(raw).length > MAX_WIRE_BYTES) return { ok: false, reason: 'too-large' }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { ok: false, reason: 'bad-json' }
  }
  const r = message.safeParse(data)
  if (r.success) return { ok: true, msg: r.data }
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    const o = data as Record<string, unknown>
    if (o.t === 'hello' && typeof o.v === 'number' && o.v !== WIRE_VERSION) {
      return { ok: false, reason: 'other-version', version: o.v }
    }
  }
  return { ok: false, reason: 'bad-shape' }
}

export type GuardAction =
  | { action: 'deliver'; msg: WireMessage }
  | { action: 'drop'; reason: DropReason }
  | { action: 'close'; reason: DropReason; version?: number }

/**
 * One per connection. Drops bad messages without effect, and says to close the connection after
 * three in a row, or at once for a peer on another version.
 */
export class WireGuard {
  private bad = 0

  receive(raw: string): GuardAction {
    const r = parseWire(raw)
    if (r.ok) {
      this.bad = 0
      return { action: 'deliver', msg: r.msg }
    }
    if (r.reason === 'other-version') return { action: 'close', reason: r.reason, version: r.version }
    this.bad++
    return this.bad >= STRIKES ? { action: 'close', reason: r.reason } : { action: 'drop', reason: r.reason }
  }
}
