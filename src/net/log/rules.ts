// The seam between the move log and the game engine.
//
// The log never looks inside a game state. It asks the rules four things:
// whose turn it is, whether a seat is still in the game, what a move does,
// and the state's hash. `src/engine` will provide an adapter that implements
// this interface over `init` / `apply` / `stateHash` from docs/engine.md.
// Until then, tests and the simulator use `toyRules` (toy-rules.ts).
//
// Every method must be pure and deterministic: same inputs, same output, on
// every peer. No clocks, no randomness, no mutation of the input state.

export type Seat = number

export type RulesResult<S> = { ok: true; state: S } | { ok: false; error: string }

export interface GameRules<Config, State, Move> {
  /** Validates an untrusted config from a genesis event for `seatCount` hands. Null if invalid. */
  parseConfig(raw: unknown, seatCount: number): Config | null
  /**
   * Validates an untrusted player move from a move event. Null if invalid.
   * Must reject moves only vote nodes may produce (skip, drop).
   */
  parseMove(raw: unknown): Move | null
  /**
   * engine.init(config, seatCount, seed). The seed is 64 hex characters (the adapter turns it
   * into bytes). An error rejects the genesis event as a whole.
   */
  init(config: Config, seatCount: number, seed: string): RulesResult<State>
  /** The seat that must sign the next move, or null once the game is over. */
  seatOnTurn(state: State): Seat | null
  /** False once a seat has been dropped. */
  isActive(state: State, seat: Seat): boolean
  /** A player's move. */
  apply(state: State, move: Move): RulesResult<State>
  /** The seat on turn timed out (a passed skip vote). */
  skip(state: State): RulesResult<State>
  /** A seat left for good (a passed drop vote). */
  drop(state: State, seat: Seat): RulesResult<State>
  /** Hash over a canonical serialisation. Carried in every move event. */
  stateHash(state: State): string
}

/** Number of seats still in the game. */
export function activeCount<C, S, M>(rules: GameRules<C, S, M>, state: S, seats: number): number {
  let n = 0
  for (let s = 0; s < seats; s++) if (rules.isActive(state, s)) n++
  return n
}
