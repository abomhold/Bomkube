// `join` events: a key saying it is in the room, under a name (net.md, "The room log").

import { z } from 'zod'
import { GAME_KIND, type SignedEvent, type Signer } from '../log/event'
import { cutName, MAX_NAME_CHARS } from '../room/room'

const joinContent = z.strictObject({
  t: z.literal('join'),
  v: z.literal(1),
  name: z
    .string()
    .min(1)
    .max(4 * MAX_NAME_CHARS)
    .refine((n) => n === cutName(n), 'name must be trimmed and at most 32 characters'),
})

export function signJoin(signer: Signer, name: string, createdAt: number): SignedEvent {
  const content = { t: 'join', v: 1, name: cutName(name) }
  return signer.sign({ kind: GAME_KIND, created_at: createdAt, tags: [], content: JSON.stringify(content) })
}

/** The name in a join event, or null if it isn't one. Doesn't check the signature. */
export function parseJoin(e: SignedEvent): { name: string } | null {
  let raw: unknown
  try {
    raw = JSON.parse(e.content)
  } catch {
    return null
  }
  const r = joinContent.safeParse(raw)
  return r.success ? { name: r.data.name } : null
}
