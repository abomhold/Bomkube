// The JSON inside a game event's `content`, and its schema checks.
// Everything here arrives from other peers, so it is parsed, never trusted.

import { z } from 'zod'

export const PROTOCOL_VERSION = 1
export const MAX_SEATS = 10

const hex64 = z.string().regex(/^[0-9a-f]{64}$/)

export const genesisContent = z.strictObject({
  t: z.literal('genesis'),
  v: z.literal(PROTOCOL_VERSION),
  /** Checked by the rules' parseConfig. */
  config: z.unknown(),
  /** Public key of each seat, in seat order. */
  seats: z
    .array(hex64)
    .min(2)
    .max(MAX_SEATS)
    .refine((s) => new Set(s).size === s.length, 'duplicate seat key'),
  /** Shuffle seed. Commit-and-reveal replaces this later (net.md, "Starting a game"). */
  seed: hex64,
  /** Play again: the finished game this one follows (net.md, "Playing again"). */
  after: hex64.optional(),
})

export const moveContent = z.strictObject({
  t: z.literal('move'),
  game: hex64,
  /** Depth of the new node: genesis is 0, so the first move is 1. Vote nodes count. */
  turnNo: z.number().int().min(1),
  prev: hex64,
  /** Checked by the rules' parseMove. */
  move: z.unknown(),
  stateHash: z.string().min(1).max(128),
})

export const voteKind = z.enum(['skip', 'drop', 'rekey'])

export const voteContent = z
  .strictObject({
    t: z.literal('vote'),
    game: hex64,
    kind: voteKind,
    prev: hex64,
    /** The seat the vote is about. */
    seat: z
      .number()
      .int()
      .min(0)
      .max(MAX_SEATS - 1),
    /** rekey only: the seat's new public key. */
    key: hex64.optional(),
  })
  .refine((v) => (v.kind === 'rekey') === (v.key !== undefined), 'key goes with rekey only')

export type GenesisContent = z.infer<typeof genesisContent>
export type MoveContent = z.infer<typeof moveContent>
export type VoteContent = z.infer<typeof voteContent>
export type VoteKind = z.infer<typeof voteKind>
export type Content = GenesisContent | MoveContent | VoteContent

const anyContent = z.union([genesisContent, moveContent, voteContent])

/** Parses an event's content string. Null for anything that isn't a valid game message. */
export function parseContent(content: string): Content | null {
  let raw: unknown
  try {
    raw = JSON.parse(content)
  } catch {
    return null
  }
  const r = anyContent.safeParse(raw)
  return r.success ? r.data : null
}
