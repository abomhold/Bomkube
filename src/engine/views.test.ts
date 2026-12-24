import { describe, expect, it } from 'vitest'
import { B, R, stateWith, t } from './testing'
import { playerView, publicView } from './views'

describe('views', () => {
  const s = stateWith({ racks: [[t(R, 1), t(R, 2)], [t(B, 3)]], pool: [t(B, 4), t(B, 5), t(B, 6)] })

  it('AC-ENG-25: public view shows counts, not racks', () => {
    const v = publicView(s)
    expect(v).toEqual({
      table: [],
      rackCounts: [2, 1],
      poolSize: 3,
      order: [0, 1],
      active: [true, true],
      opened: [false, false],
      turnSeat: 0,
      turnNo: 0,
    })
  })

  it('AC-ENG-25: player view adds that seat’s rack only', () => {
    expect(playerView(s, 1)).toEqual({ ...publicView(s), seat: 1, rack: [t(B, 3)] })
    expect(() => playerView(s, 2)).toThrow(RangeError)
  })
})
