import { describe, expect, it } from 'vitest'
import {
  encodeWire,
  MAX_BATCH_EVENTS,
  MAX_HAVE_IDS,
  MAX_WIRE_BYTES,
  parseWire,
  WIRE_VERSION,
  WireGuard,
  type WireMessage,
} from './wire'

const hex = (c: string) => c.repeat(64)
const hello: WireMessage = { t: 'hello', v: 1, key: hex('a'), proof: hex('b'), tip: null, peers: [hex('c')] }
const samples: WireMessage[] = [
  hello,
  { ...hello, tip: hex('d'), peers: [] },
  { t: 'have', ids: [hex('1'), hex('2')], more: false },
  { t: 'events', events: [{ id: 'x' }, { anything: [1, 2] }] },
  { t: 'intro', to: hex('e'), from: hex('f'), step: 'request', code: 'AbC_-1' },
]

describe('wire messages', () => {
  it('round-trip every kind', () => {
    expect(WIRE_VERSION).toBe(1)
    for (const m of samples) expect(parseWire(encodeWire(m))).toEqual({ ok: true, msg: m })
  })

  it('AC-NET-39: drop a message over 64 KB, counting bytes rather than characters', () => {
    expect(MAX_WIRE_BYTES).toBe(64 * 1024)
    const pad = (s: string) => JSON.stringify({ t: 'events', events: [{ pad: s }] })
    expect(parseWire(pad('a'.repeat(MAX_WIRE_BYTES - 40))).ok).toBe(true)
    expect(parseWire(pad('a'.repeat(MAX_WIRE_BYTES)))).toEqual({ ok: false, reason: 'too-large' })
    // 'é' is 2 bytes: fewer characters than the limit, more bytes.
    const twoByte = pad('é'.repeat(MAX_WIRE_BYTES / 2 + 10))
    expect(twoByte.length).toBeLessThan(MAX_WIRE_BYTES + 100)
    expect(parseWire(twoByte)).toEqual({ ok: false, reason: 'too-large' })
  })

  it('AC-NET-39: drop anything that fails its schema', () => {
    const bad: unknown[] = [
      'not json',
      '[]',
      'null',
      '{"t":"nope"}',
      { ...hello, extra: 1 },
      { ...hello, key: 'A'.repeat(64) },
      { ...hello, key: hex('a').slice(1) },
      { ...hello, tip: 5 },
      { ...hello, peers: Array.from({ length: 33 }, () => hex('c')) },
      { t: 'have', ids: [hex('1')] },
      { t: 'have', ids: Array.from({ length: MAX_HAVE_IDS + 1 }, () => hex('1')), more: true },
      { t: 'events', events: [] },
      { t: 'events', events: Array.from({ length: MAX_BATCH_EVENTS + 1 }, () => ({})) },
      { t: 'intro', to: hex('e'), from: hex('f'), step: 'hello', code: 'x' },
      { t: 'intro', to: hex('e'), from: hex('f'), step: 'welcome', code: 'a b' },
      { t: 'intro', to: hex('e'), from: hex('f'), step: 'welcome', code: 'a'.repeat(4097) },
    ]
    for (const b of bad) {
      const raw = typeof b === 'string' ? b : JSON.stringify(b)
      const r = parseWire(raw)
      expect(r.ok, raw.slice(0, 80)).toBe(false)
    }
    expect(MAX_BATCH_EVENTS).toBe(32)
    expect(MAX_HAVE_IDS).toBe(900)
  })

  it('tell a hello from another version apart from a malformed one', () => {
    expect(parseWire(JSON.stringify({ ...hello, v: 2 }))).toEqual({ ok: false, reason: 'other-version', version: 2 })
    expect(parseWire(JSON.stringify({ ...hello, v: 'x' }))).toEqual({ ok: false, reason: 'bad-shape' })
  })
})

describe('wire guard', () => {
  const good = encodeWire(samples[2] as WireMessage)

  it('AC-NET-39: delivers good messages and drops bad ones without effect', () => {
    const g = new WireGuard()
    expect(g.receive(good)).toEqual({ action: 'deliver', msg: samples[2] })
    expect(g.receive('junk')).toEqual({ action: 'drop', reason: 'bad-json' })
    expect(g.receive(good).action).toBe('deliver')
  })

  it('AC-NET-39: closes after three bad messages in a row; a good one in between resets the count', () => {
    const g = new WireGuard()
    expect(g.receive('junk').action).toBe('drop')
    expect(g.receive('junk').action).toBe('drop')
    expect(g.receive(good).action).toBe('deliver')
    expect(g.receive('junk').action).toBe('drop')
    expect(g.receive('junk').action).toBe('drop')
    expect(g.receive('junk')).toEqual({ action: 'close', reason: 'bad-json' })
  })

  it('closes at once on another version', () => {
    const g = new WireGuard()
    expect(g.receive(JSON.stringify({ ...hello, v: 3 }))).toEqual({
      action: 'close',
      reason: 'other-version',
      version: 3,
    })
  })
})
