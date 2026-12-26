import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { below, createStream, shuffle } from './random'

const seed = new TextEncoder().encode('rumikube test seed')

describe('createStream', () => {
  it('AC-ENG-4: reads block i as SHA-256(seed ‖ uint32_be(i)), big-endian words', () => {
    const s = createStream(seed)
    const words = Array.from({ length: 24 }, () => s.next())
    for (let block = 0; block < 3; block++) {
      const counter = Buffer.alloc(4)
      counter.writeUInt32BE(block)
      const digest = createHash('sha256').update(seed).update(counter).digest()
      for (let w = 0; w < 8; w++) expect(words[block * 8 + w]).toBe(digest.readUInt32BE(w * 4))
    }
  })
})

describe('below', () => {
  it('AC-ENG-4: stays in range', () => {
    const s = createStream(seed)
    for (const n of [1, 2, 3, 7, 10, 106, 268, 2 ** 31 + 1]) {
      for (let i = 0; i < 50; i++) {
        const v = below(s, n)
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThan(n)
      }
    }
  })

  it('AC-ENG-4: rejects values at or above the largest multiple of n', () => {
    // n = 3 * 2^30: limit = 3 * 2^30, so a word >= that is discarded.
    const words = [0xffff_ffff, 0xc000_0000, 5]
    const s = { next: () => words.shift()! }
    expect(below(s, 3 * 2 ** 30)).toBe(5)
  })
})

describe('shuffle', () => {
  it('AC-ENG-4: returns a permutation and leaves the input alone', () => {
    const input = Array.from({ length: 106 }, (_, i) => i)
    const out = shuffle(createStream(seed), input)
    expect(out).not.toEqual(input)
    expect(out.slice().sort((a, b) => a - b)).toEqual(input)
    expect(input[0]).toBe(0)
  })

  // Fixed vectors: if these change, every peer's deal changes. Bump ENGINE_VERSION in hash.ts.
  it('AC-ENG-4: matches fixed vectors', () => {
    const ten = Array.from({ length: 10 }, (_, i) => i)
    expect(shuffle(createStream(seed), ten)).toEqual(VECTOR_TEN)
    expect(shuffle(createStream(new Uint8Array(32)), ten)).toEqual(VECTOR_ZERO_SEED)
  })
})

// Cross-checked against an independent Python implementation of the spec in docs/engine.md.
const VECTOR_TEN = [8, 1, 2, 7, 4, 5, 0, 3, 6, 9]
const VECTOR_ZERO_SEED = [1, 5, 4, 6, 8, 0, 2, 7, 3, 9]
