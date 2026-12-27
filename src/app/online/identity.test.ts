import { bytesToHex } from '@noble/hashes/utils.js'
import { getPublicKey } from 'nostr-tools/pure'
import { describe, expect, it } from 'vitest'
import { fakeCrypto } from '../../net/log/event'
import { roomKey } from '../../net/room/room'
import { type KeyValue, masterSecret, newRoom, roomSigner, savedName, saveName } from './identity'

function memory(init: Record<string, string> = {}): KeyValue & { data: Record<string, string> } {
  const data = { ...init }
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v
    },
  }
}
let n = 0
const counting = (len: number) => Uint8Array.from({ length: len }, () => (n++ % 250) + 1)

describe('master secret', () => {
  it('is made once per browser and then reused', () => {
    const store = memory()
    const a = masterSecret(store, counting)
    expect(a).toHaveLength(32)
    expect(store.data['bomkube:master']).toBe(bytesToHex(a))
    expect(bytesToHex(masterSecret(store, counting))).toBe(bytesToHex(a))
  })

  it('replaces a stored value that is not 32 bytes of hex', () => {
    for (const bad of ['', 'zz', 'ab'.repeat(31), 'AB'.repeat(32), '{"x":1}']) {
      const store = memory({ 'bomkube:master': bad })
      const m = masterSecret(store, counting)
      expect(m).toHaveLength(32)
      expect(store.data['bomkube:master']).toBe(bytesToHex(m))
    }
  })
})

describe('room keys', () => {
  it('signs as the key the room spec gives for this browser and room', () => {
    const master = new Uint8Array(32).fill(5)
    const secret = new Uint8Array(16).fill(6)
    expect(roomSigner(master, secret).pubkey).toBe(getPublicKey(roomKey(master, secret)))
  })

  it('a new room has a fresh 16-byte secret and this browser as its creator', () => {
    const master = new Uint8Array(32).fill(5)
    const a = newRoom(master, counting, fakeCrypto)
    const b = newRoom(master, counting, fakeCrypto)
    expect(a.secret).toHaveLength(16)
    expect(bytesToHex(a.secret)).not.toBe(bytesToHex(b.secret))
    expect(a.creator).toBe(roomSigner(master, a.secret, fakeCrypto).pubkey)
  })
})

describe('name', () => {
  it('is saved trimmed and cut to 32 characters, and empty until set', () => {
    const store = memory()
    expect(savedName(store)).toBe('')
    saveName(store, '  Sam  ')
    expect(savedName(store)).toBe('Sam')
    saveName(store, 'x'.repeat(40))
    expect(savedName(store)).toBe('x'.repeat(32))
  })
})
