import { describe, expect, it } from 'vitest'
import { scrollFade } from './scroll'

describe('AC-UI-16: which edges fade', () => {
  it.each([
    ['fits', 0, 100, 100, 'none'],
    ['at the top', 0, 100, 300, 'bottom'],
    ['in the middle', 50, 100, 300, 'both'],
    ['at the end', 200, 100, 300, 'top'],
    ['a rounding leftover', 0, 100, 103, 'none'],
  ])('%s', (_, top, client, height, fade) => expect(scrollFade(top, client, height)).toBe(fade))
})
