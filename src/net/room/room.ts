// Room identity: the room link, its four-character code, this browser's key for the room, and the
// membership proof a peer sends first. Rules: docs/net.md, "The first online build" › "Rooms and keys"
// and "Joining".
//
// Pure: secrets come in as bytes from the caller (the browser shell makes and stores them).

import { hkdf } from '@noble/hashes/hkdf.js'
import { hmac } from '@noble/hashes/hmac.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js'

export const ROOM_SECRET_BYTES = 16
export const MASTER_SECRET_BYTES = 32
/** 31 characters: no 0, O, 1, I or L, so a code can be read aloud. */
export const ROOM_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const MAX_STEP_CODE = 4096

export interface RoomRef {
  secret: Uint8Array
  /** The creator's public key for this room, 64 lowercase hex characters. */
  creator: string
}

/**
 * A join request (`q`) or welcome (`w`) code carried after the room in a link. A request may also
 * carry the joiner's name, so the member can see who is asking: unchecked display text.
 */
export type Step = { kind: 'request' | 'welcome'; code: string; name?: string | undefined }

/** Longest name a request link carries, in characters (an emoji counts as one). */
export const MAX_NAME_CHARS = 32

function need(b: Uint8Array, n: number, what: string): void {
  if (b.length !== n) throw new Error(`${what} must be ${n} bytes`)
}

const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}

export function roomCode(secret: Uint8Array): string {
  need(secret, ROOM_SECRET_BYTES, 'room secret')
  const h = sha256(cat(utf8ToBytes('room-code|'), secret))
  let code = ''
  for (let k = 0; k < 4; k++) code += ROOM_CODE_ALPHABET[(h[k] ?? 0) % ROOM_CODE_ALPHABET.length]
  return code
}

// The order of secp256k1: a secret key is valid when 0 < k < N.
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n
const isValidSecretKey = (k: Uint8Array) => {
  const v = BigInt(`0x${bytesToHex(k)}`)
  return v > 0n && v < N
}

/** This browser's secret key for a room. `isValid` is for tests; real callers leave it out. */
export function roomKey(
  master: Uint8Array,
  secret: Uint8Array,
  isValid: (k: Uint8Array) => boolean = isValidSecretKey,
): Uint8Array {
  need(master, MASTER_SECRET_BYTES, 'master secret')
  need(secret, ROOM_SECRET_BYTES, 'room secret')
  for (let i = 0; ; i++) {
    const info = i === 0 ? 'bomkube room key' : `bomkube room key|${i}`
    const k = hkdf(sha256, master, secret, utf8ToBytes(info), 32)
    if (isValid(k)) return k
  }
}

function toB64url(b: Uint8Array): string {
  let bin = ''
  for (const x of b) bin += String.fromCharCode(x)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const B64URL = /^[A-Za-z0-9_-]+$/

function fromB64url(s: string, length: number): Uint8Array | null {
  if (!B64URL.test(s) || s.length % 4 === 1) return null
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4))
  const b = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  // Re-encoding must give the same text, so each room has exactly one link.
  return b.length === length && toB64url(b) === s ? b : null
}

/** A name trimmed and cut to `MAX_NAME_CHARS` characters. */
export function cutName(name: string): string {
  return Array.from(name.trim()).slice(0, MAX_NAME_CHARS).join('').trim()
}

const utf8Strict = new TextDecoder('utf-8', { fatal: true })

function readName(s: string): string | undefined {
  if (!B64URL.test(s) || s.length % 4 === 1) return undefined
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4))
  try {
    const name = cutName(utf8Strict.decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))))
    return name === '' ? undefined : name
  } catch {
    return undefined
  }
}

/** The fragment (without `#`): `r/<secret>/<creator>`, then `/q/<code>[/<name>]` or `/w/<code>`. */
export function formatRoomLink(room: RoomRef, step?: Step): string {
  need(room.secret, ROOM_SECRET_BYTES, 'room secret')
  const base = `r/${toB64url(room.secret)}/${toB64url(hexToBytes(room.creator))}`
  if (!step) return base
  const name = step.kind === 'request' ? cutName(step.name ?? '') : ''
  const tail = name === '' ? '' : `/${toB64url(utf8ToBytes(name))}`
  return `${base}/${step.kind === 'request' ? 'q' : 'w'}/${step.code}${tail}`
}

/** Reads a fragment from a link; null for anything that isn't exactly a room link. */
export function parseRoomLink(fragment: string): { room: RoomRef; step?: Step } | null {
  const parts = fragment.replace(/^#/, '').split('/')
  if (parts[0] !== 'r' || parts.length < 3 || parts.length > 6 || parts.length === 4) return null
  const secret = fromB64url(parts[1] ?? '', ROOM_SECRET_BYTES)
  const creator = fromB64url(parts[2] ?? '', 32)
  if (!secret || !creator) return null
  const room = { secret, creator: bytesToHex(creator) }
  if (parts.length === 3) return { room }
  const kind = parts[3] === 'q' ? 'request' : parts[3] === 'w' ? 'welcome' : null
  const code = parts[4] ?? ''
  if (!kind || !B64URL.test(code) || code.length > MAX_STEP_CODE) return null
  if (parts.length === 5) return { room, step: { kind, code } }
  // A sixth part is a request's name; one that doesn't read is dropped, not the whole link.
  if (kind !== 'request') return null
  const name = readName(parts[5] ?? '')
  return { room, step: name === undefined ? { kind, code } : { kind, code, name } }
}

function proofBytes(secret: Uint8Array, sessionId: number, pubkey: string): Uint8Array {
  need(secret, ROOM_SECRET_BYTES, 'room secret')
  return hmac(sha256, secret, utf8ToBytes(`bomkube hello|${sessionId >>> 0}|${pubkey}`))
}

/** What a peer sends in its `hello` to show it holds the room link. */
export function membershipProof(secret: Uint8Array, sessionId: number, pubkey: string): string {
  return bytesToHex(proofBytes(secret, sessionId, pubkey))
}

/** Checks a proof from an untrusted peer, in constant time. */
export function checkMembershipProof(secret: Uint8Array, sessionId: number, pubkey: string, proof: string): boolean {
  if (!/^[0-9a-f]{64}$/.test(proof)) return false
  const want = proofBytes(secret, sessionId, pubkey)
  const got = hexToBytes(proof)
  let diff = 0
  for (let i = 0; i < want.length; i++) diff |= (want[i] ?? 0) ^ (got[i] ?? 0)
  return diff === 0
}
