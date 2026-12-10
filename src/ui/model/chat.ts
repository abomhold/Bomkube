// Unread chat count for the phone's Chat tab. Pure.

import type { ChatMessage, Seat } from '../contract'

/** Messages from other players after the first `seen` messages. */
export function unreadCount(chat: ChatMessage[], you: Seat, seen: number): number {
  return chat.slice(seen).filter((m) => m.seat !== you).length
}
