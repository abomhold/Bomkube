import { describe, expect, it } from 'vitest'
import { MAX_BATCH_EVENTS, MAX_HAVE_IDS } from '../wire/wire'
import { BATCH_BYTES, eventBatches, haveMessages } from './batch'

const id = (i: number) => i.toString(16).padStart(64, '0')

describe('have messages', () => {
  it('split at 900 IDs, with more on every message but the last', () => {
    expect(haveMessages([])).toEqual([{ t: 'have', ids: [], more: false }])
    const ms = haveMessages(Array.from({ length: 2 * MAX_HAVE_IDS + 5 }, (_, i) => id(i)))
    expect(ms.map((m) => [m.ids.length, m.more])).toEqual([
      [900, true],
      [900, true],
      [5, false],
    ])
  })
})

describe('event batches', () => {
  it('hold at most 32 events, and stop before 60 KB', () => {
    expect(BATCH_BYTES).toBe(60 * 1024)
    const small = Array.from({ length: 70 }, (_, i) => ({ id: id(i) }))
    expect(eventBatches(small).map((b) => b.events.length)).toEqual([MAX_BATCH_EVENTS, MAX_BATCH_EVENTS, 6])
    const big = Array.from({ length: 10 }, (_, i) => ({ id: id(i), pad: 'x'.repeat(20_000) }))
    const batches = eventBatches(big)
    for (const b of batches) expect(new TextEncoder().encode(JSON.stringify(b)).length).toBeLessThanOrEqual(BATCH_BYTES)
    expect(batches.flatMap((b) => b.events)).toEqual(big)
    expect(eventBatches([])).toEqual([])
  })
})
