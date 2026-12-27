import { describe, expect, it } from 'vitest'
import { fakeCrypto, GAME_KIND } from '../log/event'
import { secretFor } from '../log/testkit'
import { parseAgain, signAgain } from './again'

const signer = fakeCrypto.signer(secretFor(0))
const GAME = 'a'.repeat(64)

describe('again events', () => {
  it('carry the finished game, in the game event format', () => {
    const e = signAgain(signer, GAME, 5)
    expect(e.kind).toBe(GAME_KIND)
    expect(JSON.parse(e.content)).toEqual({ t: 'again', v: 1, after: GAME })
    expect(parseAgain(e)).toEqual({ after: GAME })
  })

  it('refuses anything else', () => {
    const forged = (content: unknown) =>
      signer.sign({ kind: GAME_KIND, created_at: 1, tags: [], content: JSON.stringify(content) })
    for (const bad of [
      { t: 'again', v: 1, after: 'xyz' },
      { t: 'again', v: 2, after: GAME },
      { t: 'again', v: 1 },
      { t: 'again', v: 1, after: GAME, extra: 1 },
      { t: 'join', v: 1, name: 'Sam' },
    ])
      expect(parseAgain(forged(bad)), JSON.stringify(bad)).toBeNull()
  })
})
