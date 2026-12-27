// A room's events in IndexedDB (net.md, "The room log" › "Storage"): database `bomkube`, store
// `events`, one record per room and event ID. Browser only; what the records mean is the room log's job.

import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex } from '@noble/hashes/utils.js'
import type { SignedEvent } from '../../net/log/event'

const DB = 'bomkube'
const STORE = 'events'

let opened: Promise<IDBDatabase> | undefined

function db(): Promise<IDBDatabase> {
  opened ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return opened
}

/** The key prefix for a room: a hash of its secret, so the secret itself isn't a key. */
export const roomPrefix = (secret: Uint8Array) => `${bytesToHex(sha256(secret)).slice(0, 32)}|`

export interface EventDisk {
  load(): Promise<unknown[]>
  save(e: SignedEvent): Promise<void>
}

export function roomDisk(secret: Uint8Array): EventDisk {
  const prefix = roomPrefix(secret)
  const range = () => IDBKeyRange.bound(prefix, `${prefix}￿`)
  return {
    async load() {
      try {
        const d = await db()
        return await new Promise<unknown[]>((resolve, reject) => {
          const req = d.transaction(STORE).objectStore(STORE).getAll(range())
          req.onsuccess = () => resolve(req.result as unknown[])
          req.onerror = () => reject(req.error)
        })
      } catch {
        return [] // storage blocked: the room still works, it just isn't kept
      }
    },
    async save(e) {
      try {
        const d = await db()
        await new Promise<void>((resolve, reject) => {
          const tx = d.transaction(STORE, 'readwrite')
          tx.objectStore(STORE).put(e, prefix + e.id)
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
        })
      } catch {}
    },
  }
}
