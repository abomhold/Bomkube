import { getEventHash } from 'nostr-tools/pure'
import { describe, expect, it } from 'vitest'
import { fakeCrypto, GAME_KIND, nostrCrypto, parseEvent } from './event'
import { secretFor } from './testkit'

const tpl = { kind: GAME_KIND, created_at: 1, tags: [['x', 'y']], content: '{"a":1}' }

describe('signing', () => {
  for (const [name, crypto] of [
    ['nostr', nostrCrypto],
    ['fake', fakeCrypto],
  ] as const) {
    it(`AC-NET-9: ${name}: signs, verifies, and rejects tampering`, () => {
      const s = crypto.signer(secretFor(0))
      const e = s.sign(tpl)
      expect(e.pubkey).toBe(s.pubkey)
      expect(parseEvent(JSON.parse(JSON.stringify(e)))).toEqual(e)
      expect(crypto.verify(e)).toBe(true)
      expect(crypto.verify({ ...e, content: '{"a":2}' })).toBe(false)
      // The right ID with a well-formed signature from someone else.
      const other = crypto.signer(secretFor(1)).sign(tpl)
      expect(crypto.verify({ ...e, sig: other.sig })).toBe(false)
      expect(crypto.verify({ ...e, pubkey: crypto.signer(secretFor(1)).pubkey })).toBe(false)
    })
  }

  it('both give an event its NIP-01 ID', () => {
    const real = nostrCrypto.signer(secretFor(0)).sign(tpl)
    const { sig: _, id: __, ...unsigned } = real
    expect(real.id).toBe(getEventHash({ ...unsigned, tags: tpl.tags }))
    const { sig: ___, id, ...fake } = fakeCrypto.signer(secretFor(0)).sign(tpl)
    expect(id).toBe(getEventHash({ ...fake, tags: tpl.tags }))
  })
})

describe('parseEvent', () => {
  it('AC-NET-9: rejects anything not shaped like an event', () => {
    const e = fakeCrypto.signer(secretFor(0)).sign(tpl)
    expect(parseEvent(null)).toBeNull()
    expect(parseEvent({ ...e, id: 'X'.repeat(64) })).toBeNull()
    expect(parseEvent({ ...e, sig: 'ab' })).toBeNull()
    expect(parseEvent({ ...e, tags: [[1]] })).toBeNull()
    expect(parseEvent({ ...e, created_at: 1.5 })).toBeNull()
  })
})
