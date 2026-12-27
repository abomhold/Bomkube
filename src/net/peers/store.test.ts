import { describe, expect, it } from 'vitest'
import { moveOn, playOrDraw, table } from '../log/testkit'
import { emptyStore, historyStore } from './store'

describe('historyStore', () => {
  it('says new, known or rejected, and lists what it holds oldest first', () => {
    const t = table(3)
    const h = t.history()
    const s = historyStore(h)
    expect(s.tip()).toBe(t.genesis.id)
    const e = moveOn(t, h.tip(), playOrDraw(h.tip().state))
    expect(s.add(e)).toBe('new')
    expect(s.add(e)).toBe('known')
    expect(s.add({ junk: true })).toBe('rejected')
    expect(s.has(e.id)).toBe(true)
    expect(s.all().map((x) => x.id)).toEqual([t.genesis.id, e.id])
    expect(s.tip()).toBe(e.id)
  })

  it('counts an event waiting for its parent as new', () => {
    const t = table(3)
    const full = t.history()
    const e1 = moveOn(t, full.tip(), playOrDraw(full.tip().state))
    full.add(e1)
    const e2 = moveOn(t, full.tip(), playOrDraw(full.tip().state))
    const s = historyStore(t.history())
    expect(s.add(e2)).toBe('new')
    expect(s.has(e2.id)).toBe(true)
  })
})

describe('emptyStore', () => {
  it('holds nothing and takes nothing', () => {
    const t = table(3)
    const s = emptyStore()
    expect(s.add(t.genesis)).toBe('rejected')
    expect(s.has(t.genesis.id)).toBe(false)
    expect(s.all()).toEqual([])
    expect(s.tip()).toBeNull()
  })
})
