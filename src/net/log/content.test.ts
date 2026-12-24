import { describe, expect, it } from 'vitest'
import { parseContent } from './content'

const h = (c: string) => c.repeat(64)

describe('parseContent', () => {
  it('AC-NET-8: accepts the three game messages', () => {
    expect(
      parseContent(JSON.stringify({ t: 'genesis', v: 1, config: {}, seats: [h('a'), h('b')], seed: h('c') })),
    ).not.toBeNull()
    expect(
      parseContent(JSON.stringify({ t: 'move', game: h('a'), turnNo: 1, prev: h('a'), move: {}, stateHash: 'x' })),
    ).not.toBeNull()
    expect(
      parseContent(JSON.stringify({ t: 'vote', game: h('a'), kind: 'skip', prev: h('a'), seat: 0 })),
    ).not.toBeNull()
    expect(
      parseContent(JSON.stringify({ t: 'vote', game: h('a'), kind: 'rekey', prev: h('a'), seat: 0, key: h('d') })),
    ).not.toBeNull()
  })

  it('AC-NET-8: rejects malformed, extra fields, duplicate seats and misplaced keys', () => {
    expect(parseContent('{')).toBeNull()
    expect(parseContent(JSON.stringify({ t: 'chat', text: 'hi' }))).toBeNull()
    expect(
      parseContent(JSON.stringify({ t: 'genesis', v: 1, config: {}, seats: [h('a'), h('a')], seed: h('c') })),
    ).toBeNull()
    expect(parseContent(JSON.stringify({ t: 'genesis', v: 1, config: {}, seats: [h('a')], seed: h('c') }))).toBeNull()
    expect(parseContent(JSON.stringify({ t: 'vote', game: h('a'), kind: 'rekey', prev: h('a'), seat: 0 }))).toBeNull()
    expect(
      parseContent(JSON.stringify({ t: 'vote', game: h('a'), kind: 'skip', prev: h('a'), seat: 0, key: h('d') })),
    ).toBeNull()
    expect(
      parseContent(JSON.stringify({ t: 'move', game: h('a'), turnNo: 0, prev: h('a'), move: {}, stateHash: 'x' })),
    ).toBeNull()
    expect(
      parseContent(
        JSON.stringify({ t: 'move', game: h('a'), turnNo: 1, prev: h('a'), move: {}, stateHash: 'x', z: 1 }),
      ),
    ).toBeNull()
  })
})
