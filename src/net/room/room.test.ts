import { hkdf } from '@noble/hashes/hkdf.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js'
import { getPublicKey } from 'nostr-tools/pure'
import { describe, expect, it } from 'vitest'
import {
  checkMembershipProof,
  formatRoomLink,
  MAX_NAME_CHARS,
  membershipProof,
  parseRoomLink,
  ROOM_CODE_ALPHABET,
  type RoomRef,
  roomCode,
  roomKey,
} from './room'

const bytes = (n: number, fill: number) => new Uint8Array(n).fill(fill)
const secretA = bytes(16, 1)
const secretB = bytes(16, 2)
const masterA = bytes(32, 7)
const masterB = bytes(32, 8)
const creator = getPublicKey(roomKey(masterA, secretA))
const room: RoomRef = { secret: secretA, creator }

describe('room code', () => {
  it('AC-NET-37: is the same for the same secret, four characters from the allowed alphabet', () => {
    expect(ROOM_CODE_ALPHABET).toBe('23456789ABCDEFGHJKMNPQRSTUVWXYZ')
    const code = roomCode(secretA)
    expect(roomCode(new Uint8Array(secretA))).toBe(code)
    expect(code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{4}$/)
  })

  it('AC-NET-37: takes character k from byte k of the hash, modulo 31', () => {
    const h = sha256(new Uint8Array([...utf8ToBytes('room-code|'), ...secretA]))
    const expected = [0, 1, 2, 3].map((k) => ROOM_CODE_ALPHABET[(h[k] ?? 0) % 31]).join('')
    expect(roomCode(secretA)).toBe(expected)
  })

  it('tells most rooms apart', () => {
    const codes = new Set(Array.from({ length: 50 }, (_, i) => roomCode(bytes(16, i))))
    expect(codes.size).toBeGreaterThan(45)
  })
})

describe('room key', () => {
  it('AC-NET-37: is the same for the same master and room, and differs between rooms and browsers', () => {
    const k = bytesToHex(roomKey(masterA, secretA))
    expect(bytesToHex(roomKey(new Uint8Array(masterA), new Uint8Array(secretA)))).toBe(k)
    expect(bytesToHex(roomKey(masterA, secretB))).not.toBe(k)
    expect(bytesToHex(roomKey(masterB, secretA))).not.toBe(k)
  })

  it('AC-NET-37: is HKDF-SHA256 of the master, salted with the room secret', () => {
    const expected = hkdf(sha256, masterA, secretA, utf8ToBytes('bomkube room key'), 32)
    expect(bytesToHex(roomKey(masterA, secretA))).toBe(bytesToHex(expected))
    expect(() => getPublicKey(roomKey(masterA, secretA))).not.toThrow()
  })

  it('moves on to info "|1" when the first bytes are not a valid secret key', () => {
    let calls = 0
    const key = roomKey(masterA, secretA, () => calls++ > 0)
    const expected = hkdf(sha256, masterA, secretA, utf8ToBytes('bomkube room key|1'), 32)
    expect(bytesToHex(key)).toBe(bytesToHex(expected))
  })

  it('refuses a master or secret of the wrong length', () => {
    expect(() => roomKey(bytes(31, 1), secretA)).toThrow()
    expect(() => roomKey(masterA, bytes(15, 1))).toThrow()
    expect(() => roomCode(bytes(17, 1))).toThrow()
  })
})

describe('room link', () => {
  it('round-trips a room, with and without a request or welcome code', () => {
    for (const step of [undefined, { kind: 'request', code: 'AbC_-12' }, { kind: 'welcome', code: 'xyz' }] as const) {
      const link = formatRoomLink(room, step)
      expect(link).toMatch(step ? /^r\/[\w-]+\/[\w-]+\/[qw]\/[\w-]+$/ : /^r\/[\w-]+\/[\w-]+$/)
      const back = parseRoomLink(link)
      expect(back?.room.creator).toBe(creator)
      expect(bytesToHex(back?.room.secret ?? new Uint8Array())).toBe(bytesToHex(secretA))
      expect(back?.step).toEqual(step)
    }
  })

  it('accepts a leading # and refuses anything malformed', () => {
    expect(parseRoomLink(`#${formatRoomLink(room)}`)?.room.creator).toBe(creator)
    const good = formatRoomLink(room).split('/')
    for (const bad of [
      '',
      'r',
      'game/mockup',
      `r/${good[1]}`,
      `x/${good[1]}/${good[2]}`,
      `r/${good[1]}A/${good[2]}`, // secret too long
      `r/${good[1]?.slice(1)}/${good[2]}`, // secret too short
      `r/${good[1]}/${good[2]?.slice(2)}`, // creator too short
      `r/${good[1]}/${good[2]}/z/abc`, // unknown step
      `r/${good[1]}/${good[2]}/q/`, // empty code
      `r/${good[1]}/${good[2]}/q/a+b`, // not base64url
      `r/${good[1]}/${good[2]}/q/${'a'.repeat(4097)}`, // code too long
      `r/${good[1]}/${good[2]}/q/abc/U2Ft/extra`,
      `r/${good[1]}/${good[2]}/w/abc/U2Ft`,
    ]) {
      expect(parseRoomLink(bad), bad).toBeNull()
    }
  })
})

describe('the name in a join request', () => {
  const nameOf = (link: string) => {
    const step = parseRoomLink(link)?.step
    return step?.kind === 'request' ? step.name : 'not a request'
  }

  it('AC-NET-50: reads back the same name, in any script', () => {
    for (const name of ['Sam', 'Zoë', 'José María', '小明', 'Ana 🎲']) {
      const link = formatRoomLink(room, { kind: 'request', code: 'abc', name })
      expect(link).toMatch(/^r\/[\w-]+\/[\w-]+\/q\/abc\/[\w-]+$/)
      expect(nameOf(link)).toBe(name)
      expect(parseRoomLink(link)?.step?.code).toBe('abc')
    }
  })

  it('AC-NET-50: is cut to 32 characters, counting an emoji as one', () => {
    expect(MAX_NAME_CHARS).toBe(32)
    const long = `${'é'.repeat(30)}🎲🎲🎲🎲`
    expect(nameOf(formatRoomLink(room, { kind: 'request', code: 'abc', name: long }))).toBe(`${'é'.repeat(30)}🎲🎲`)
  })

  it('AC-NET-50: an empty, missing or unreadable name reads as no name, and the room and code still read', () => {
    const base = formatRoomLink(room, { kind: 'request', code: 'abc' })
    expect(base.split('/')).toHaveLength(5)
    expect(formatRoomLink(room, { kind: 'request', code: 'abc', name: '' })).toBe(base)
    expect(formatRoomLink(room, { kind: 'request', code: 'abc', name: '   ' })).toBe(base)
    for (const bad of ['', '+a', 'A', '_w']) {
      // '_w' decodes to a byte that is not valid UTF-8
      const r = parseRoomLink(`${base}/${bad}`)
      expect(r?.room.creator, bad).toBe(creator)
      expect(r?.step, bad).toEqual({ kind: 'request', code: 'abc' })
    }
  })

  it('a welcome never carries a name', () => {
    const w = formatRoomLink(room, { kind: 'welcome', code: 'xyz', name: 'Sam' })
    expect(w.split('/')).toHaveLength(5)
    expect(parseRoomLink(`${w}/U2Ft`)).toBeNull()
  })
})

describe('membership proof', () => {
  const key = creator
  it('checks only with the same secret, session and key', () => {
    const proof = membershipProof(secretA, 0xdeadbeef, key)
    expect(proof).toMatch(/^[0-9a-f]{64}$/)
    expect(checkMembershipProof(secretA, 0xdeadbeef, key, proof)).toBe(true)
    expect(checkMembershipProof(secretB, 0xdeadbeef, key, proof)).toBe(false)
    expect(checkMembershipProof(secretA, 0xdeadbeee, key, proof)).toBe(false)
    expect(checkMembershipProof(secretA, 0xdeadbeef, getPublicKey(roomKey(masterB, secretA)), proof)).toBe(false)
  })

  it('refuses a malformed proof without throwing', () => {
    for (const bad of ['', 'zz', '0'.repeat(63), '0'.repeat(65), 'G'.repeat(64)]) {
      expect(checkMembershipProof(secretA, 1, key, bad)).toBe(false)
    }
  })
})
