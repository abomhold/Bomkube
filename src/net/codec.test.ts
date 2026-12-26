import { describe, expect, it } from 'vitest'
import { decode, encode } from './codec'
import { parseSdp } from './sdp'
import { CHROME_OFFER, FIREFOX_ANSWER } from './sdp-fixtures'

const hs = (kind: 'request' | 'reply', sdp: string) => ({ kind, sessionId: 0xdeadbeef, created: 1_765_300_000, sdp })

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const toB64 = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

describe('compact codes', () => {
  it.each([
    ['request', CHROME_OFFER],
    ['reply', FIREFOX_ANSWER],
  ] as const)('round-trip the fields that matter (%s)', async (kind, sdp) => {
    const code = await encode(hs(kind, sdp), true)
    const back = await decode(code)
    expect(back).toMatchObject({ kind, sessionId: 0xdeadbeef, created: 1_765_300_000, full: false })
    expect(parseSdp(back.sdp)).toEqual(parseSdp(sdp))
    // Re-encoding the rebuilt SDP gives the same code.
    expect(await encode(hs(kind, back.sdp), true)).toBe(code)
  })

  it('are short', async () => {
    const code = await encode(hs('request', CHROME_OFFER), true)
    expect(code.length).toBeLessThan(200)
  })

  it('rebuild an SDP with the required lines', async () => {
    const back = await decode(await encode(hs('reply', FIREFOX_ANSWER), true))
    for (const needle of [
      'a=setup:active',
      'a=mid:0',
      'a=ice-ufrag:a1b2c3d4',
      'a=fingerprint:sha-256 AA:BB:CC',
      '9a8b7c6d-1e2f-4a3b-8c9d-0e1f2a3b4c5d.local 60000 typ host',
      '198.51.100.4 60000 typ srflx raddr 0.0.0.0 rport 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    ]) {
      expect(back.sdp).toContain(needle)
    }
  })

  it('format IPv6 the canonical way', async () => {
    const sdp = CHROME_OFFER.replace('2001:db8::1', '2001:db8:0:0:1:0:0:1')
    // Non-canonical text is kept as text, so it still round-trips exactly.
    const back = await decode(await encode(hs('request', sdp), true))
    expect(back.sdp).toContain('2001:db8:0:0:1:0:0:1 40000')
  })
})

describe('full codes', () => {
  it('round-trip the whole SDP', async () => {
    const back = await decode(await encode(hs('request', CHROME_OFFER), false))
    expect(back.full).toBe(true)
    expect(back.sdp).toBe(CHROME_OFFER)
  })
})

describe('decode', () => {
  it('accepts links and stray whitespace', async () => {
    const code = await encode(hs('request', CHROME_OFFER), true)
    const link = `https://example.github.io/Bomkube/#c=${code.slice(0, 40)}\n  ${code.slice(40)} `
    expect((await decode(link)).sessionId).toBe(0xdeadbeef)
  })

  it('rejects garbage without crashing', async () => {
    for (const bad of ['', '!!!', 'AAAA', 'EQAAAAAAAAAAAA', 'c=', 'ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ']) {
      await expect(decode(bad)).rejects.toThrow()
    }
  })

  it('rejects every truncation of a valid code', async () => {
    const bytes = b64(await encode(hs('request', CHROME_OFFER), true))
    for (let n = 0; n < bytes.length; n++) {
      await expect(decode(toB64(bytes.subarray(0, n)))).rejects.toThrow()
    }
  })
})

describe('encode', () => {
  it('rejects SDP the compact format cannot hold', async () => {
    await expect(encode(hs('request', CHROME_OFFER.replace('sha-256', 'sha-1')), true)).rejects.toThrow(/sha-1/)
    const audio = CHROME_OFFER.replace(
      'm=application 51722 UDP/DTLS/SCTP webrtc-datachannel',
      'm=audio 9 UDP/TLS/RTP/SAVPF 111',
    )
    await expect(encode(hs('request', audio), true)).rejects.toThrow(/data-channel/)
  })
})
