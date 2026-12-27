// `again` events: a seat of a finished game tapping Play again (net.md, "Playing again").

import { z } from 'zod'
import { GAME_KIND, type SignedEvent, type Signer } from '../log/event'

const againContent = z.strictObject({
  t: z.literal('again'),
  v: z.literal(1),
  after: z.string().regex(/^[0-9a-f]{64}$/),
})

export function signAgain(signer: Signer, after: string, createdAt: number): SignedEvent {
  const content = { t: 'again', v: 1, after }
  return signer.sign({ kind: GAME_KIND, created_at: createdAt, tags: [], content: JSON.stringify(content) })
}

/** The game an again event follows, or null if it isn't one. Doesn't check the signature. */
export function parseAgain(e: SignedEvent): { after: string } | null {
  let raw: unknown
  try {
    raw = JSON.parse(e.content)
  } catch {
    return null
  }
  const r = againContent.safeParse(raw)
  return r.success ? { after: r.data.after } : null
}
