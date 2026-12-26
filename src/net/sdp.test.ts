import { describe, expect, it } from 'vitest'
import { buildSdp, parseSdp } from './sdp'
import { CHROME_OFFER } from './sdp-fixtures'

describe('SDP', () => {
  it('keeps UDP candidates and drops TCP ones', () => {
    const c = parseSdp(CHROME_OFFER)
    expect(c.candidates.map((x) => x.addr.fam)).toEqual(['mdns', 'v4', 'v6'])
  })

  it('writes candidate priorities as unsigned 32-bit numbers', () => {
    const sdp = buildSdp(parseSdp(CHROME_OFFER), 1)
    const prios = [...sdp.matchAll(/a=candidate:\d+ 1 udp (\d+)/g)].map((m) => Number(m[1]))
    expect(prios[0]).toBe(126 * 2 ** 24 + 65535 * 256 + 255)
    for (const p of prios) expect(p).toBeLessThan(2 ** 32)
  })
})
