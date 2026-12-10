import { describe, expect, it } from 'vitest'
import type { ChatMessage } from '../contract'
import { unreadCount } from './chat'

const msg = (seat: number, i: number): ChatMessage => ({ id: `${i}`, seat, text: 'hi', at: i })

describe('unreadCount', () => {
  const chat = [msg(1, 0), msg(0, 1), msg(2, 2), msg(0, 3), msg(3, 4)]
  it('counts only other players, after what was seen', () => {
    expect(unreadCount(chat, 0, 0)).toBe(3)
    expect(unreadCount(chat, 0, 3)).toBe(1)
    expect(unreadCount(chat, 0, 5)).toBe(0)
  })
})
