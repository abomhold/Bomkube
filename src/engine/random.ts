// The seeded random stream and shuffle. See docs/engine.md ("Determinism").
//
// Block i of the stream is SHA-256(seed ‖ uint32_be(i)), read as eight big-endian uint32 values.
// Every peer that holds the seed gets the same numbers, on any engine that follows this spec.

import { sha256 } from '@noble/hashes/sha2.js'

const TWO_32 = 0x1_0000_0000

export interface Stream {
  /** The next uint32 from the stream. */
  next(): number
}

export function createStream(seed: Uint8Array): Stream {
  const input = new Uint8Array(seed.length + 4)
  input.set(seed)
  const counter = new DataView(input.buffer, seed.length, 4)
  let block = 0
  let words: DataView | undefined
  let index = 8
  return {
    next() {
      if (index === 8) {
        counter.setUint32(0, block)
        const digest = sha256(input)
        words = new DataView(digest.buffer, digest.byteOffset, digest.byteLength)
        block += 1
        index = 0
      }
      const word = words!.getUint32(index * 4)
      index += 1
      return word
    },
  }
}

/** A uniform integer in `[0, n)`, by rejection sampling so there is no modulo bias. */
export function below(stream: Stream, n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > TWO_32) throw new RangeError(`bad bound ${n}`)
  const limit = Math.floor(TWO_32 / n) * n
  for (;;) {
    const v = stream.next()
    if (v < limit) return v % n
  }
}

/** Fisher–Yates from the last index down. Returns a new array. */
export function shuffle<T>(stream: Stream, items: readonly T[]): T[] {
  const out = items.slice()
  for (let i = out.length - 1; i > 0; i--) {
    const j = below(stream, i + 1)
    const tmp = out[i]!
    out[i] = out[j]!
    out[j] = tmp
  }
  return out
}
