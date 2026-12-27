// Who this browser is: its master secret, its key in each room, and the player's name
// (docs/net.md, "The first online build" › "Rooms and keys" and "The browser shell").
// Storage and randomness are passed in, so this runs in Node tests.

import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js'
import { type Crypto, nostrCrypto, type Signer } from '../../net/log/event'
import { cutName, MASTER_SECRET_BYTES, ROOM_SECRET_BYTES, type RoomRef, roomKey } from '../../net/room/room'

export interface KeyValue {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export type Random = (n: number) => Uint8Array

const MASTER = 'bomkube:master'
const NAME = 'bomkube:name'

/** This browser's master secret: made once, then read back. A damaged value is replaced. */
export function masterSecret(store: KeyValue, random: Random): Uint8Array {
  const saved = store.getItem(MASTER)
  if (saved !== null && /^[0-9a-f]{64}$/.test(saved)) return hexToBytes(saved)
  const fresh = random(MASTER_SECRET_BYTES)
  store.setItem(MASTER, bytesToHex(fresh))
  return fresh
}

/** The signer for this browser in the room with this secret. */
export function roomSigner(master: Uint8Array, secret: Uint8Array, crypto: Crypto = nostrCrypto): Signer {
  return crypto.signer(roomKey(master, secret))
}

/** A new room, created by this browser. */
export function newRoom(master: Uint8Array, random: Random, crypto: Crypto = nostrCrypto): RoomRef {
  const secret = random(ROOM_SECRET_BYTES)
  return { secret, creator: roomSigner(master, secret, crypto).pubkey }
}

export function savedName(store: KeyValue): string {
  return cutName(store.getItem(NAME) ?? '')
}

export function saveName(store: KeyValue, name: string): void {
  store.setItem(NAME, cutName(name))
}

/** The browser's own randomness. */
export const browserRandom: Random = (n) => crypto.getRandomValues(new Uint8Array(n))
