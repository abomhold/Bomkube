// docs/ui.md, "Design pass 2", criterion 3.
import { describe, expect, it } from 'vitest'
import { arrivals } from './arrivals'

describe('arrivals', () => {
  it('is null when nothing changed', () => {
    expect(arrivals([1, 2, 3], [1, 2, 3])).toBeNull()
  })
  it('names the tiles that were not on the table before', () => {
    expect(arrivals([1, 2, 3], [1, 2, 9, 3, 7])).toEqual(new Set([9, 7]))
  })
  it('does not count a tile moved between sets, or one taken back', () => {
    expect(arrivals([1, 2, 3], [3, 1, 2])).toEqual(new Set())
    expect(arrivals([1, 2, 3], [1, 2])).toEqual(new Set())
  })
})
