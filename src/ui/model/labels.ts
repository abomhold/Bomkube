// Words the UI shows for network and game states (docs/ui.md, "States that come from the network").
// Pure: callers pass `now` so these are testable.

import type { HistoryEntry, Notice, Pace, PlayCheck, PlayerInfo, SetCheck, Sync, Turn } from '../contract'

export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** "3 min", "2 h", "4 days": for waits and last-seen times. */
export function ago(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 48) return `${h} h`
  return `${Math.floor(h / 24)} days`
}

export function syncLabel(sync: Sync): { text: string; tone: 'ok' | 'busy' | 'bad' } {
  switch (sync.state) {
    case 'synced':
      return { text: 'Synced', tone: 'ok' }
    case 'syncing':
      return { text: 'Syncing…', tone: 'busy' }
    case 'offline':
      return { text: "Offline: moves will send when you're back", tone: 'bad' }
  }
}

/** Every peer we know of is unreachable. False with no peers at all (a local game): there is nobody to lose. */
export function nobodyOnline(sync: Sync): boolean {
  return sync.peers.length > 0 && sync.peers.every((p) => p.state === 'lost')
}

export function peerLabel(state: Sync['peers'][number]['state']): string {
  return { connected: 'Connected', connecting: 'Connecting…', lost: 'Lost' }[state]
}

/** The pill in the header: whose turn and how long is left. */
export function turnPill(turn: Turn, you: number, name: string, pace: Pace, now: number): string {
  const who = turn.seat === you ? 'Your turn' : `${name}'s turn`
  if (turn.deadline === null || pace === 'mail') return who
  return `${who} · ${clock(turn.deadline - now)}`
}

/** The second line of a player row, or null when there's nothing unusual to say (AC-UI-24). */
export function playerStatus(p: PlayerInfo, turn: Turn, now: number): string | null {
  if (!p.active) return 'Left the game'
  if (p.seat === turn.seat) return turn.seen ? 'Thinking' : "Hasn't seen it yet"
  if (p.presence.kind === 'away') return 'Away'
  if (p.presence.kind === 'offline') return `Last seen ${ago(now - p.presence.lastSeen)} ago`
  return p.opened ? null : 'Not opened yet'
}

/** The note on the rack before opening, e.g. "Opening 27 / 30". Null once opened. */
export function openingLine(opened: boolean, needed: number, thisTurn: number): string | null {
  if (opened) return null
  return `Opening ${thisTurn} / ${needed}`
}

/** A set's label: points while being built, "Not a set" when invalid, otherwise none (AC-UI-17). */
export function setLabel(check: SetCheck, beingBuilt: boolean): string | null {
  if (check.kind === 'invalid') return 'Not a set'
  return beingBuilt ? `${check.points}` : null
}

/** Why Done is off, once the player has moved a tile; never the opening total, which the rack shows. */
export function doneHint(play: PlayCheck, moved: boolean): string | null {
  if (play.ok || !moved) return null
  if (play.code === 'opening-points' || play.code === 'not-your-turn') return null
  return play.reason
}

export function historyLine(e: HistoryEntry, name: string): string {
  const a = e.action
  switch (a.kind) {
    case 'played':
      return `${name} played ${plural(a.tiles, 'tile')}`
    case 'opened':
      return `${name} opened with ${plural(a.tiles, 'tile')} (${a.points})`
    case 'drew':
      return `${name} drew`
    case 'passed':
      return `${name} passed`
    case 'skipped':
      return `${name} was skipped`
    case 'dropped':
      return `${name} left the game`
  }
}

export function noticeText(n: Notice, nameOf: (seat: number) => string): string {
  switch (n.kind) {
    case 'skip-vote': {
      const who = nameOf(n.seat)
      return `${who}'s time is up. Skip their turn? ${n.yes} of ${n.of} voted (${n.needed} needed)`
    }
    case 'you-were-skipped':
      return `Your turn was skipped while you were away. You drew ${plural(n.drew, 'tile')}.`
    case 'history-changed':
      return "The game caught up with moves you hadn't received."
    case 'rebased':
      return 'The table changed while you were arranging. Your rack is kept.'
    case 'connect-failed':
      return `Couldn't connect to ${n.name} directly. Try Wi-Fi instead of mobile data, or ask someone else to let you in.`
    case 'started-without-you':
      return 'The next game started without you. You can watch it.'
  }
}

export function waitingLine(name: string, pace: Pace, turn: Turn, now: number): string | null {
  if (pace !== 'mail') return null
  return `Waiting for ${name} (${ago(now - turn.startedAt)})`
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}
