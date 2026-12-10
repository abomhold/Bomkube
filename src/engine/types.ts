// Shared types for the engine. See docs/engine.md ("Data model" and "Moves").

/** Every physical tile has its own integer ID in `0..T-1`, so duplicate copies are distinguishable. */
export type TileId = number

/** Index into the seats (`racks`, `active`, `opened` are all indexed by seat). */
export type Seat = number

export interface Config {
  /** k: number of colours. 4 in the official sets. */
  colours: number
  /** Highest tile value. 13 in the official sets. */
  maxValue: number
  /** c: copies of each coloured number. */
  copies: number
  /** J: number of jokers. */
  jokers: number
  /** Tiles dealt to each player. */
  handSize: number
  /** Points the opening meld must reach. 0 turns the opening rule off entirely (no minimum, table usable at once). */
  openingPoints: number
  /** The official joker-retrieval rule; see jokers.ts. Off by default. */
  strictJoker: boolean
  /** Tiles drawn when the network layer skips a player who ran out of time. */
  timeoutDraw: 1 | 3
}

export type ResultReason = 'out' | 'stalemate' | 'last-standing'

export interface Result {
  reason: ResultReason
  winner: Seat
  /** By seat. Seats that dropped out score 0. Sums to 0. */
  scores: number[]
}

export interface GameState {
  config: Config
  /** Turn order, shuffled from the seed. `order[0]` moved first. */
  order: Seat[]
  /** By seat; false once the seat has dropped. */
  active: boolean[]
  /** Fixed order for the whole game; tiles before `poolPos` have been drawn. Dropped racks are appended. */
  pool: TileId[]
  /** Next position to draw from. */
  poolPos: number
  /** By seat, each sorted by ID. */
  racks: TileId[][]
  /** Canonical sets (see sets.ts), in canonical order (see table.ts). */
  table: TileId[][]
  /** Moves applied so far. */
  turnNo: number
  /** Index into `order` of the seat on turn. */
  turn: number
  /** By seat: has made the opening meld. */
  opened: boolean[]
  /** Consecutive passes (draws or skips with an empty pool). */
  passes: number
  /** Set when the game ends. No move is accepted after that. */
  result?: Result
}

export type Move =
  /** The whole table after the move. The new rack is derived from it. */
  | { type: 'play'; table: TileId[][] }
  | { type: 'draw' }
  /** Issued by the network layer when the player on turn ran out of time. */
  | { type: 'skip' }
  /** Issued by the network layer when a player has left for good. */
  | { type: 'drop'; seat: Seat }

export type ErrorCode =
  | 'bad-config'
  | 'bad-seat-count'
  | 'bad-seed'
  | 'bad-move'
  | 'game-over'
  | 'unknown-tile'
  | 'duplicate-tile'
  | 'table-tile-removed'
  | 'nothing-played'
  | 'not-in-rack'
  | 'invalid-set'
  | 'opening-touches-table'
  | 'opening-too-low'
  | 'joker-not-replaced'
  | 'joker-not-reused'
  | 'bad-seat'
  | 'seat-inactive'

export interface EngineError {
  code: ErrorCode
  message: string
}

export type Outcome<T> = { ok: true; value: T } | { ok: false; error: EngineError }

export const ok = <T>(value: T): Outcome<T> => ({ ok: true, value })
export const fail = <T = never>(code: ErrorCode, message: string): Outcome<T> => ({
  ok: false,
  error: { code, message },
})
