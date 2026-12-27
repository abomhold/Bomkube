import { describe, expect, it } from 'vitest'
import { fakeCrypto, GAME_KIND } from '../log/event'
import { secretFor } from '../log/testkit'
import { parseJoin, signJoin } from './join'

const signer = fakeCrypto.signer(secretFor(0))

describe('join events', () => {
  it('AC-NET-51: carry the name, cut to 32 characters, in the game event format', () => {
    const e = signJoin(signer, '  Sam  ', 100)
    expect(e.kind).toBe(GAME_KIND)
    expect(e.pubkey).toBe(signer.pubkey)
    expect(JSON.parse(e.content)).toEqual({ t: 'join', v: 1, name: 'Sam' })
    expect(parseJoin(e)).toEqual({ name: 'Sam' })
    expect(parseJoin(signJoin(signer, 'x'.repeat(40), 1))).toEqual({ name: 'x'.repeat(32) })
  })

  it('AC-NET-51: a join whose name is empty, too long, untrimmed or the wrong type is refused', () => {
    const forged = (content: unknown) =>
      signer.sign({ kind: GAME_KIND, created_at: 1, tags: [], content: JSON.stringify(content) })
    for (const bad of [
      { t: 'join', v: 1, name: '' },
      { t: 'join', v: 1, name: 'x'.repeat(33) },
      { t: 'join', v: 1, name: ' Sam' },
      { t: 'join', v: 1, name: 7 },
      { t: 'join', v: 2, name: 'Sam' },
      { t: 'join', v: 1, name: 'Sam', extra: true },
      { t: 'genesis', v: 1 },
    ]) {
      expect(parseJoin(forged(bad)), JSON.stringify(bad)).toBeNull()
    }
    expect(parseJoin({ ...signJoin(signer, 'Sam', 1), content: 'not json' })).toBeNull()
  })
})
