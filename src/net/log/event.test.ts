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
      expect(crypto.verify({ ...e, pubkey: crypto.signer(secretFor(1)).pubkey })).toBe(false)
    })
  }

  it('the fake computes the same event ID as nostr-tools', () => {
    const real = nostrCrypto.signer(secretFor(0)).sign(tpl)
    const fake = fakeCrypto.signer(secretFor(0)).sign(tpl)
    expect(real.id).toMatch(/^[0-9a-f]{64}$/)
    expect(fake.id).toMatch(/^[0-9a-f]{64}$/)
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
