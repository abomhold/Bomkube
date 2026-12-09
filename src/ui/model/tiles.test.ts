import { describe, expect, it } from 'vitest'
import type { Deck } from '../contract'
import { jokerId, sortByColour, sortByValue, tileFace, tileId } from './tiles'

const deck: Deck = { colours: 4, maxValue: 13, copies: 2, jokers: 2 }

describe('tileFace', () => {
  it('decodes the engine layout', () => {
    expect(tileFace(deck, 0)).toEqual({ id: 0, joker: false, colour: 'blue', value: 1 })
    expect(tileFace(deck, 13 + 4)).toEqual({ id: 17, joker: false, colour: 'orange', value: 5 })
    expect(tileFace(deck, 52 + 3 * 13 + 12)).toMatchObject({ colour: 'black', value: 13 })
    expect(tileFace(deck, 104)).toEqual({ id: 104, joker: true })
  })

  it('round-trips with tileId for every tile', () => {
    for (let id = 0; id < 104; id++) {
      const f = tileFace(deck, id)
      if (f.joker) throw new Error('unexpected joker')
      expect(tileId(deck, f.colour, f.value, Math.floor(id / 52))).toBe(id)
    }
  })

  it('handles six-colour decks', () => {
    const six: Deck = { colours: 6, maxValue: 13, copies: 2, jokers: 4 }
    expect(tileFace(six, tileId(six, 'purple', 7))).toMatchObject({ colour: 'purple', value: 7 })
    expect(tileFace(six, jokerId(six, 3)).joker).toBe(true)
  })

  it('rejects colours the deck does not have', () => {
    expect(() => tileId(deck, 'green', 1)).toThrow()
    expect(() => jokerId(deck, 2)).toThrow()
  })
})

describe('sorting', () => {
  const r5 = tileId(deck, 'red', 5)
  const b5 = tileId(deck, 'blue', 5)
  const b3 = tileId(deck, 'blue', 3)
  const j = jokerId(deck)

  it('777 sorts by value then colour, jokers last', () => {
    expect(sortByValue(deck, [j, r5, b5, b3])).toEqual([b3, b5, r5, j])
  })

  it('789 sorts by colour then value, jokers last', () => {
    expect(sortByColour(deck, [r5, j, b5, b3])).toEqual([b3, b5, r5, j])
  })
})
