// Signed events in the Nostr format (NIP-01): the ID is the SHA-256 of the
// canonical serialisation, the signature is BIP-340 Schnorr over secp256k1.
//
// Signing sits behind a small interface so the simulator can swap in a fast
// fake (real Schnorr verification costs ~1 ms per event per peer, which makes
// thousands of random games too slow for the test suite). The fake still
// computes real event IDs, so fork choice and vote IDs behave the same.

import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { finalizeEvent, getEventHash, getPublicKey, verifyEvent } from 'nostr-tools/pure'

/** Kind for every durable game message (stored range 1000–9999). */
export const GAME_KIND = 7411

export interface SignedEvent {
  readonly id: string
  readonly pubkey: string
  readonly created_at: number
  readonly kind: number
  readonly tags: readonly (readonly string[])[]
  readonly content: string
  readonly sig: string
}

export interface EventTemplate {
  kind: number
  created_at: number
  tags: string[][]
  content: string
}

export interface Signer {
  readonly pubkey: string
  sign(template: EventTemplate): SignedEvent
}

export interface Crypto {
  signer(secretKey: Uint8Array): Signer
  /** Checks the ID and signature of an event already shaped by `parseEvent`. */
  verify(event: SignedEvent): boolean
}

function plain(e: SignedEvent): SignedEvent {
  // A fresh object with only the event fields: nostr-tools caches verification
  // results on the object, and an untrusted object must not bring its own.
  return {
    id: e.id,
    pubkey: e.pubkey,
    created_at: e.created_at,
    kind: e.kind,
    tags: e.tags.map((t) => [...t]),
    content: e.content,
    sig: e.sig,
  }
}

export const nostrCrypto: Crypto = {
  signer(secretKey) {
    const key = new Uint8Array(secretKey)
    return {
      pubkey: getPublicKey(key),
      sign: (t) => plain(finalizeEvent({ ...t, tags: t.tags.map((x) => [...x]) }, key)),
    }
  },
  verify(event) {
    const e = plain(event)
    return verifyEvent({ ...e, tags: e.tags.map((t) => [...t]) })
  },
}

function h(s: string): string {
  return bytesToHex(sha256(utf8ToBytes(s)))
}

function fakeSig(pubkey: string, id: string): string {
  return h(`sig:${pubkey}:${id}`) + h(`sig2:${id}:${pubkey}`)
}

/**
 * NOT SECURE. Anyone can forge these signatures. For the simulator and tests
 * only, where every peer plays by the rules about whose key it signs with.
 */
export const fakeCrypto: Crypto = {
  signer(secretKey) {
    const pubkey = h(`pk:${bytesToHex(secretKey)}`)
    return {
      pubkey,
      sign(t) {
        const unsigned = { ...t, tags: t.tags.map((x) => [...x]), pubkey }
        const id = getEventHash(unsigned)
        return { ...unsigned, id, sig: fakeSig(pubkey, id) }
      },
    }
  },
  verify(e) {
    const id = getEventHash({ ...e, tags: e.tags.map((t) => [...t]) })
    return id === e.id && e.sig === fakeSig(e.pubkey, e.id)
  },
}

const HEX64 = /^[0-9a-f]{64}$/
const HEX128 = /^[0-9a-f]{128}$/

export function isHex64(x: unknown): x is string {
  return typeof x === 'string' && HEX64.test(x)
}

/** Shapes untrusted input into a SignedEvent, or null. Does not check the signature. */
export function parseEvent(x: unknown): SignedEvent | null {
  if (typeof x !== 'object' || x === null) return null
  const r = x as Record<string, unknown>
  if (!isHex64(r.id) || !isHex64(r.pubkey) || typeof r.sig !== 'string' || !HEX128.test(r.sig)) return null
  if (!Number.isSafeInteger(r.created_at) || !Number.isSafeInteger(r.kind)) return null
  if (typeof r.content !== 'string' || !Array.isArray(r.tags)) return null
  const tags: string[][] = []
  for (const t of r.tags) {
    if (!Array.isArray(t) || !t.every((v) => typeof v === 'string')) return null
    tags.push([...t])
  }
  return {
    id: r.id,
    pubkey: r.pubkey,
    created_at: r.created_at as number,
    kind: r.kind as number,
    tags,
    content: r.content,
    sig: r.sig,
  }
}
