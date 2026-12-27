// The contract between the UI and whatever drives it.
//
// Today a mock (src/ui/mock) implements it. Later the log layer (src/net) will, by
// replaying the move log through the engine and adding what it knows about the network.
// Nothing in here is React; it's plain data so it can be built and tested in Node.
//
// The UI never changes game state directly: it reads a GameSnapshot, keeps the player's
// uncommitted arrangement locally (model/arrangement.ts), and calls GameSource.play or
// .draw when the player commits. See docs/ui.md.

export type TileId = number
export type Seat = number

/** The shape of the tile set, enough to decode a TileId (engine.md, "Deriving a tile from its ID"). */
export interface Deck {
  colours: number
  maxValue: number
  copies: number
  jokers: number
}

/** How long a turn may take. "mail" has no timer. */
export type Pace = 'live' | 'slow' | 'mail'

export type Presence = { kind: 'online' } | { kind: 'away' } | { kind: 'offline'; lastSeen: number }

export interface PlayerInfo {
  seat: Seat
  name: string
  tileCount: number
  opened: boolean
  presence: Presence
  /** False once the player has left for good. */
  active: boolean
}

export interface Turn {
  seat: Seat
  /** Epoch ms when the turn times out, or null when the pace has no timer. */
  deadline: number | null
  /** Epoch ms when the turn started. */
  startedAt: number
  /** Whether the player on turn has received it yet. */
  seen: boolean
}

export interface PeerLink {
  name: string
  state: 'connected' | 'connecting' | 'lost'
}

export interface Sync {
  state: 'synced' | 'syncing' | 'offline'
  peers: PeerLink[]
}

/** Things that show as a banner over the table. Each has an id so it can be dismissed or voted on. */
export type Notice =
  | { id: string; kind: 'skip-vote'; seat: Seat; yes: number; needed: number; of: number; myVote: boolean | null }
  | { id: string; kind: 'you-were-skipped'; drew: number }
  | { id: string; kind: 'history-changed' }
  | { id: string; kind: 'rebased' }
  | { id: string; kind: 'connect-failed'; name: string }
  | { id: string; kind: 'started-without-you' }

export type HistoryAction =
  /** `points`: table total after minus before (docs/ui.md, "Scoreboard and history table"). */
  | { kind: 'played'; tiles: number; points: number }
  | { kind: 'drew' }
  | { kind: 'passed' }
  | { kind: 'skipped' }
  | { kind: 'dropped' }
  | { kind: 'opened'; tiles: number; points: number }

export interface HistoryEntry {
  turnNo: number
  seat: Seat
  action: HistoryAction
  /**
   * True once a majority of seats has built on it (net.md, "Simulator findings": the next player
   * building on it isn't enough, a split can still undo it).
   */
  settled: boolean
  /** Set when the player signed two different moves for this turn. */
  conflict: boolean
  /** The table after this turn, for "show the table at this point". */
  table: TileId[][]
}

export interface ChatMessage {
  id: string
  seat: Seat
  text: string
  at: number
}

/** How a finished game ended (engine.md, "Winning and scoring"). */
export interface GameResult {
  reason: 'out' | 'stalemate' | 'last-standing'
  winner: Seat
  /** Final score by seat: the winner's is positive, the others' negative or zero. */
  scores: number[]
}

/** Play again after an online game (ui.md, "Playing again"). */
export interface Rematch {
  /** You tapped Play again. */
  in: boolean
  /** Players who are in, and those it is waiting for, by name in seat order. */
  inNames: string[]
  waitingFor: string[]
  /** Of those it is waiting for, the ones not connected now. */
  notConnected: string[]
  /** "Start with N": the number who are in, once you and someone else are and not everyone is; else null. */
  startWith: number | null
}

export interface GameSnapshot {
  deck: Deck
  /** The room's link secret. The UI shows a short fingerprint of it, never a readable name. */
  roomSecret: string
  /** The room code from the room secret (net.md, "Rooms and keys"), where the room has one; else a code is derived from `roomSecret`. */
  roomCode?: string | undefined
  you: Seat
  /** Turn order, by seat. */
  order: Seat[]
  players: PlayerInfo[]
  turn: Turn
  pace: Pace
  /** Committed table. */
  table: TileId[][]
  /** Your committed rack. */
  rack: TileId[]
  poolCount: number
  openingPoints: number
  sync: Sync
  /** Your move has been made but no peer has accepted it yet. */
  sending: boolean
  notices: Notice[]
  history: HistoryEntry[]
  chat: ChatMessage[]
  /** Set once the game is over: the game screen is replaced by the result. */
  result: GameResult | null
  /** Set on the result of an online game this player had a seat in. */
  rematch?: Rematch | null | undefined
}

export type SetKind = 'run' | 'group' | 'invalid'

export interface SetCheck {
  kind: SetKind
  /** Points, counting a joker as the tile it stands for. 0 when invalid. */
  points: number
}

/** Why a play isn't allowed. `code` lets the UI decide where (or whether) to show the reason. */
export type PlayProblem = 'not-your-turn' | 'no-tiles' | 'invalid-sets' | 'opening-table' | 'opening-points'

export type PlayCheck = { ok: true } | { ok: false; code: PlayProblem; reason: string }

/**
 * The bits of the rules the UI needs for instant local validation.
 * The engine will provide these; mock/rules.ts is a stand-in until then.
 */
export interface Rules {
  checkSet(deck: Deck, tiles: TileId[]): SetCheck
  checkPlay(input: {
    deck: Deck
    oldTable: TileId[][]
    newTable: TileId[][]
    opened: boolean
    openingPoints: number
  }): PlayCheck
}

export interface GameSource {
  getSnapshot(): GameSnapshot
  subscribe(listener: () => void): () => void
  /** Commit a turn: the whole table after the move (engine.md, "Moves"). */
  play(table: TileId[][]): void
  draw(): void
  vote(noticeId: string, yes: boolean): void
  dismiss(noticeId: string): void
  chat(text: string): void
  /** Online games: tap Play again on the result. */
  playAgain?(): void
  /** Online games: start the next game with those who are in. */
  startNow?(): void
}
