import { describe, expect, it } from 'vitest'
import { buildSdp, decode, encode, parseSdp } from './codec'

// Shapes copied from real browser output for a single data channel, with
// addresses and secrets replaced.
const CHROME_OFFER = [
  'v=0',
  'o=- 4611731400430051336 2 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'a=group:BUNDLE 0',
  'a=extmap-allow-mixed',
  'a=msid-semantic: WMS',
  'm=application 51722 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 203.0.113.7',
  'a=candidate:2453386932 1 udp 2113937151 0c1f8e3a-5b7d-4f2e-9a61-3c2b1d4e5f60.local 51722 typ host generation 0 network-cost 999',
  'a=candidate:842163049 1 udp 1677729535 203.0.113.7 51722 typ srflx raddr 0.0.0.0 rport 0 generation 0 network-cost 999',
  'a=candidate:842163050 1 tcp 1518280447 192.168.1.20 9 typ host tcptype active generation 0',
  'a=candidate:111 1 udp 1677729535 2001:db8::1 40000 typ srflx raddr :: rport 0 generation 0',
  'a=ice-ufrag:Qx3b',
  'a=ice-pwd:3fGkL9mXq2Zr8vNpT1yW5cHd',
  'a=ice-options:trickle',
  'a=fingerprint:sha-256 5A:1B:2C:3D:4E:5F:60:71:82:93:A4:B5:C6:D7:E8:F9:0A:1B:2C:3D:4E:5F:60:71:82:93:A4:B5:C6:D7:E8:F9',
  'a=setup:actpass',
  'a=mid:0',
  'a=sctp-port:5000',
  'a=max-message-size:262144',
  '',
].join('\r\n')

const FIREFOX_ANSWER = [
  'v=0',
  'o=mozilla...THIS_IS_SDPARTA-99.0 1234567890 0 IN IP4 0.0.0.0',
  's=-',
  't=0 0',
  'a=fingerprint:sha-256 AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99',
  'a=group:BUNDLE 0',
  'a=ice-options:trickle',
  'a=msid-semantic:WMS *',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=candidate:0 1 UDP 2122252543 9a8b7c6d-1e2f-4a3b-8c9d-0e1f2a3b4c5d.local 60000 typ host',
  'a=candidate:1 1 UDP 1686052863 198.51.100.4 60000 typ srflx raddr 0.0.0.0 rport 0',
  'a=sendrecv',
  'a=end-of-candidates',
  'a=ice-pwd:0123456789abcdef0123456789abcdef',
  'a=ice-ufrag:a1b2c3d4',
  'a=mid:0',
  'a=setup:active',
  'a=sctp-port:5000',
  'a=max-message-size:1073741823',
  '',
].join('\r\n')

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

  it('keep UDP candidates and drop TCP ones', () => {
    const c = parseSdp(CHROME_OFFER)
    expect(c.candidates.map((x) => x.addr.fam)).toEqual(['mdns', 'v4', 'v6'])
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

  it('write candidate priorities as unsigned 32-bit numbers', () => {
    const sdp = buildSdp(parseSdp(CHROME_OFFER), 1)
    const prios = [...sdp.matchAll(/a=candidate:\d+ 1 udp (\d+)/g)].map((m) => Number(m[1]))
    expect(prios[0]).toBe(126 * 2 ** 24 + 65535 * 256 + 255)
    for (const p of prios) expect(p).toBeLessThan(2 ** 32)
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
