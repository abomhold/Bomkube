import { describe, expect, it } from 'vitest'
import { defaultConfig, tileCount } from './config'
import { init } from './setup'
import { accountedTiles } from './testing'

const seed = new TextEncoder().encode('setup seed')

describe('init', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10])('AC-ENG-3: deals %i players 14 tiles each and pools the rest', (players) => {
    const c = defaultConfig(players)
    const r = init(c, players, seed)
    if (!r.ok) throw new Error(r.error.message)
    const s = r.value
    expect(s.order.slice().sort((a, b) => a - b)).toEqual(Array.from({ length: players }, (_, i) => i))
    for (const rack of s.racks) expect(rack).toHaveLength(14)
    expect(s.pool).toHaveLength(tileCount(c) - 14 * players)
    expect(accountedTiles(s)).toEqual(Array.from({ length: tileCount(c) }, (_, i) => i))
    expect(s.turn).toBe(0)
    expect(s.opened.every((o) => !o)).toBe(true)
  })

  it('AC-ENG-5: is deterministic and depends on the seed', () => {
    const c = defaultConfig(4)
    expect(init(c, 4, seed)).toEqual(init(c, 4, seed))
    expect(init(c, 4, seed)).not.toEqual(init(c, 4, new Uint8Array([1])))
  })

  it('AC-ENG-5: rejects bad seeds and seat counts', () => {
    const c = defaultConfig(4)
    const code = (r: ReturnType<typeof init>) => (r.ok ? 'ok' : r.error.code)
    expect(code(init(c, 4, new Uint8Array(0)))).toBe('bad-seed')
    expect(code(init(c, 4, 'seed' as never))).toBe('bad-seed')
    expect(code(init(c, 1, seed))).toBe('bad-seat-count')
  })
})
