# Engine

Rules and state model for a browser tile-rummy game (Rummikub-style).

The engine is pure, deterministic logic: no UI, no networking, no clock, no randomness of its own. Every peer runs the same engine over the same move log and must reach the same state (see net.md). That requirement drives several choices below.

## Scope

- 2–10 players. The tile set is sized from the player count.
- Rules follow the official rulebook where it's specific; departures are listed under "Rule options".
- Don't use the "Rummikub" name or official art in a public release; it's a trademark.

## Tile set

| Edition | Colours (k) | Numbers | Copies per tile (c) | Jokers (J) | Total | Players |
|---|---|---|---|---|---|---|
| Standard | 4 | 1–13 | 2 | 2 | 106 | 2–4 |
| Six-player | 4 | 1–13 | 3 | 4 | 160 | 2–6 |

Every player is dealt 14 tiles in both editions.

### Scaling formula

Fitted to the two official editions. Two data points fit any line, so this is the simplest consistent pattern, not an official rule.

- Copies: `c = max(2, ceil(P / 2))`. The `max` keeps 2 players on the standard set, as the table below says; `ceil(2 / 2)` alone would give 52 tiles and no jokers.
- Jokers: `J = 2 * (c - 1)`
- Total: `T = 13 * k * c + J` (k = 4 gives `T = 54c - 2`)
- Pool after the deal: `T - 14 * P`

| Players | c | Jokers | Tiles (k = 4) | Pool at max players | Tiles per player |
|---|---|---|---|---|---|
| 2–4 | 2 | 2 | 106 | 50 | 26.5 |
| 5–6 | 3 | 4 | 160 | 76 | 26.7 |
| 7–8 | 4 | 6 | 214 | 102 | 26.8 |
| 9–10 | 5 | 8 | 268 | 128 | 26.8 |

`defaultConfig(P)` returns the row for P. The lobby can override any field.

Caveats for 7–10 players:

- A group holds at most one tile per colour, so extra copies mostly feed runs and leave duplicates. A 6-colour deck is the alternative (groups of 3–6 tiles). Its numbers need playtesting: k = 6, c = 2, J = 4 is 160 tiles (20 per player at 8, thin); k = 6, c = 3, J = 6 is 240 tiles (24 per player at 10).
- Games get long: a round is up to 10 turns.

Build the tile set from the config. Never hard-code 106.

## Determinism

All peers must compute identical states from identical inputs.

- **Integers only.** No floats, no `Date`, no `Math.random`, no iteration over unordered maps.
- **Seeded shuffle, fully specified.**
  - Random stream: block `i` is `SHA-256(seed ‖ uint32_be(i))`, consumed as big-endian uint32 values.
  - Fisher–Yates from the last index down. For an index in `[0, i]`, use rejection sampling (discard values `>= floor(2^32 / (i+1)) * (i+1)`) so there is no modulo bias.
- **Canonical sets.** The engine normalises every table set before storing it (groups sorted by colour then ID; runs in ascending position). Two tables that mean the same thing are then byte-identical.
- **State hash.** `stateHash(state)` is SHA-256 over a fixed-order serialisation: the UTF-8 of `JSON.stringify([ENGINE_VERSION, [colours, maxValue, copies, jokers, handSize, openingPoints, strictJoker, timeoutDraw], order, active, pool, poolPos, racks, table, turnNo, turn, opened, passes, result ? [reason, winner, scores] : null])`. Only integers, booleans and arrays appear, so the string is the same in every engine. Bump `ENGINE_VERSION` whenever the rules or the format change. Each move in the log carries the hash of the state it produces, so a peer running a different engine version is detected on the first move instead of silently diverging.

## Data model

Tiles are integer IDs `0..T-1`. Every physical tile has its own ID, so duplicates are distinguishable and plain set operations are enough.

```ts
type TileId = number
type Seat = number                 // index into seats

type Config = {
  colours: number                  // k, default 4
  maxValue: number                 // default 13
  copies: number                   // c
  jokers: number                   // J
  handSize: number                 // default 14
  openingPoints: number            // default 30
  strictJoker: boolean             // default false, see Rule options
  timeoutDraw: 1 | 3               // tiles drawn on a skip, default 1
}

type GameState = {
  config: Config
  order: Seat[]                    // turn order, shuffled from the seed
  active: boolean[]                // by seat; false once dropped
  pool: TileId[]                   // fixed order for the whole game
  poolPos: number                  // next position to draw
  racks: TileId[][]                // by seat
  table: TileId[][]                // canonical sets
  turnNo: number                   // moves applied so far
  turn: number                     // index into order
  opened: boolean[]                // by seat
  passes: number                   // consecutive passes with an empty pool
  result?: Result                  // set when the game ends
}
```

### Deriving a tile from its ID

```ts
const normal = colours * maxValue * copies
isJoker(id) = id >= normal
colour(id)  = Math.floor(id / maxValue) % colours
value(id)   = (id % maxValue) + 1
```

The pool is an array plus a position, not a stack. "Pool position k" then names the same tile for every peer, which the hidden-rack options in net.md rely on.

## Setup

`init(config, seatCount, seed)`:

1. `order` = the seats, shuffled with the seeded stream. `order[0]` goes first. (The official rule is "highest drawn tile starts"; a seeded shuffle is equivalent.)
2. All tile IDs are shuffled with the same stream.
3. Seat `order[s]` gets tiles `[s * handSize, (s + 1) * handSize)`.
4. The rest is the pool, with `poolPos = 0`.

## Moves

```ts
type Move =
  | { type: 'play', table: TileId[][] }   // the whole table after the move
  | { type: 'draw' }
  | { type: 'skip' }                      // issued by the network layer, never by the player
  | { type: 'drop', seat: Seat }          // issued by the network layer

apply(state, move): { ok: true, value: GameState } | { ok: false, error: EngineError }
```

A result object rather than a bare union, so callers can't mistake an error for a state. `EngineError` has a stable `code` (e.g. `opening-too-low`) and a readable `message`. `apply` never throws and never mutates its input, so a rejected move leaves the old state as it was.

- **`play` carries only the new table.** The new rack is derived: `rack - (newTable - oldTable)`. A rack can never be sent wrong, and the message is smaller.
- **`draw`:** takes `pool[poolPos]`. With an empty pool it's a pass (`passes += 1`).
- **`skip`:** the player on turn ran out of time. They draw `timeoutDraw` tiles (or pass, with an empty pool) and the turn moves on. The network layer decides when a skip is legitimate.
- **`drop`:** a player has left for good. If they were on turn, the turn passes on. Their seat goes inactive and their rack goes to the end of the pool, sorted by ID. If one active player remains, they win.

Rearranging during a turn is never sent, so there is nothing to restore on a timeout. The official "put everything back and draw 3" penalty maps to `timeoutDraw: 3`.

## Validating a `play`

Accepted only if all of these hold:

1. **Tiles are conserved.**
   - No ID appears twice in `newTable`.
   - Every tile on the old table is still on the new table (nothing returns to a rack).
   - `added = newTable - oldTable` is non-empty and a subset of the player's rack.
2. **Every set is valid** (next section).
3. **Opening meld**, if the player hasn't opened and `openingPoints > 0`:
   - Every old set is still present with the same tiles. Sets are compared as sets of tile IDs, not by order, so re-sending a joker set with its jokers in another position (which reads as a different run) still counts as untouched. The official rule forbids using table tiles in the opening.
   - The new sets total at least `openingPoints`. A joker counts as the tile it stands for.
   - Then `opened = true`.
4. **Win:** if the derived rack is empty, the game ends.

The earlier draft measured the opening as "new table value minus old table value". That was wrong: rearranging sets with jokers changes the table's value without playing anything.

## Validating a set

A set has 3 or more tiles, with at least one that isn't a joker.

- **Group:** 3 to `colours` tiles, all the same value, no repeated colour. Jokers fill the missing colours.
- **Run:** one colour, consecutive values. Position fixes each joker's value: find the first real tile at index `j` with value `v`; the run starts at `v - j` and every real tile must match its position. The run must stay inside `1..maxValue` (no wrap-around).
- **Ambiguous sets** (e.g. joker, joker, 7 is a group of 7s worth 21 or a run 5-6-7 worth 18): valid if either reading is valid. For opening points, take the higher reading.

### Canonical form (as built)

- A run without jokers may be sent in any order; it is stored ascending.
- A run with jokers must be sent in ascending order, because position fixes each joker's value. A descending joker run is rejected rather than guessed at.
- Anything that isn't a run in that order is tried as a group and stored sorted by colour then ID, jokers last.
- A set that reads both ways keeps its run order. Without `strictJoker` the difference doesn't matter: the next player re-sends the whole table anyway.
- The table's sets are then sorted lexicographically by tile ID. Racks are kept sorted by ID.

## End of game and scoring

- **Going out:** a player who empties their rack wins.
  - Each loser scores minus their rack total, a joker counting 30.
  - The winner scores plus the sum.
- **Stalemate:** the pool is empty and every active player has passed in a row (`passes == active players`). The lowest rack total wins; a tie goes to the seat earliest in `order` (the rulebook doesn't say).
  - Each loser scores minus (their total minus the winner's total).
  - The winner scores plus the sum.
- **Last one standing:** everyone else dropped. The winner is recorded and every seat scores 0. The rulebook doesn't cover it; the owner chose this on 2026-12-26.
- Seats that dropped score 0 in every case, and only active seats compete in a stalemate.

## Rule options

| Option | Default | Official rule |
|---|---|---|
| `openingPoints` | 30 | 30. Set 0 to turn the opening rule off: no minimum, and players may use table tiles from their first play |
| `strictJoker` | off | On: a joker taken out of a set must be replaced by the tile it stood for, must be used in a new set the same turn, and needs at least one rack tile played. Off: any rearrangement is fine if the final table is valid. Most digital versions use off |
| `timeoutDraw` | 1 | 1 for running out of time, 3 for an unfinished move |
| Turn timer | Network layer, see net.md | 1 minute |

How `strictJoker` is checked (`jokers.ts`):

- A joker's faces are every tile it can stand for under any valid reading of its set: one face in a run, any missing colour in a group (the official rule lets either missing colour replace a joker in a group of three).
- A joker is kept, not taken out, while its old and new faces overlap. Adding tiles around a joker, or moving it to another set where it stands for the same tile, never triggers the rule.
- A joker taken out needs (a) a tile with one of its old faces, from the rack or elsewhere on the table, in a set with the old set's remaining tiles, and (b) to end up in a set with at least one tile played from the rack this turn.
- The rulebook's "only after the initial meld" follows from the opening rule, which forbids touching table sets. With `openingPoints: 0` it doesn't apply.

Not supported: runs wrapping from 13 to 1, and drawing 2 tiles after opening (house rules seen in other implementations).

## Views

- `publicView(state)`: table, rack counts, pool size, turn, who has opened, result.
- `playerView(state, seat)`: the public view plus that seat's rack.

In the default secrecy mode every peer holds the full state and the UI renders from `playerView`. The hidden-rack modes in net.md change who can compute what.

## Acceptance criteria

Each rule above, as facts a test checks. The sections above explain them; where the two seem to differ, that's a bug in this document. Unit tests sit beside the modules in `src/engine`; the last group plays whole random games (`bot.test.ts`).

*Tile set and setup*

- **AC-ENG-1** For 2 to 10 players the default set has the copies, jokers and total in the "Scaling formula" table, 14-tile hands and a 30-point opening. Other player counts are refused.
- **AC-ENG-2** A config is refused if a field is missing, not of its type or out of range, if the seat count isn't 2 to 10, or if the set has too few tiles to deal every hand. Unknown fields are dropped.
- **AC-ENG-3** A new game deals every seat its hand, puts the rest in the pool, and uses each tile exactly once.
- **AC-ENG-4** The random stream and the shuffle follow "Determinism" exactly and match fixed vectors.
- **AC-ENG-5** The same config, seat count and seed always give the same game; another seed gives another game. An empty or malformed seed is refused.
- **AC-ENG-6** Every tile ID maps to one colour, value and copy, or to a joker, and every other value is not a tile.

*Sets*

- **AC-ENG-7** A run is 3 or more tiles of one colour with consecutive values, inside 1 to `maxValue` (13) with no wrap-around.
- **AC-ENG-8** A group is 3 to 4 tiles (up to the number of colours) of one value with no colour repeated.
- **AC-ENG-9** A joker in a run stands for the tile at its position, so a run with jokers must be sent in ascending order. A set of only jokers is invalid.
- **AC-ENG-10** A set that reads as both a run and a group counts the higher total.
- **AC-ENG-11** The same sets give the same stored table, whatever order the sets are sent in, and whatever order the tiles of a set without jokers are in.

*Playing*

- **AC-ENG-12** A play is refused if a tile appears twice, a table tile is missing, an added tile isn't in the player's rack, nothing is added, a set is invalid, or the table is malformed.
- **AC-ENG-13** The new rack is the old rack less the tiles added. Once opened, a player may rearrange the table freely.
- **AC-ENG-14** An opening play needs new sets worth at least `openingPoints` (30 passes, 29 doesn't) and leaves every set already on the table with the same tiles, in any order.
- **AC-ENG-15** With `openingPoints: 0` there is no minimum and the table is usable from the first play.
- **AC-ENG-16** A draw takes the next pool tile and passes the turn. With an empty pool it is a pass.
- **AC-ENG-17** A skip draws `timeoutDraw` tiles, or as many as the pool has.
- **AC-ENG-18** A dropped seat's rack goes to the end of the pool, sorted by ID, and the seat gets no more turns. If it was on turn, the turn passes on. A seat can't be dropped twice.
- **AC-ENG-19** With `strictJoker` on, a joker taken from a set must be replaced by a tile it stood for and used in a set with a tile played from the rack this turn. Adding tiles around a joker isn't taking it.
- **AC-ENG-20** A refused move, however malformed, changes nothing. No move is accepted after the game ends.

*Ending*

- **AC-ENG-21** A player who empties their rack wins the sum of the other racks, each loser paying theirs, a joker counting 30.
- **AC-ENG-22** When the pool is empty and every active player passes in a row, the lowest rack wins and each loser pays the difference. Dropped seats don't count.
- **AC-ENG-27** A tie for the lowest rack goes to the tied seat earliest in `order`.
- **AC-ENG-23** When one active player is left they win, and every score is 0.

*State*

- **AC-ENG-24** `stateHash` is the same for the same seed and moves, changes with every move, and matches a fixed vector.
- **AC-ENG-25** `publicView` shows rack counts and no racks; `playerView` adds only that seat's rack.
- **AC-ENG-26** Any random game, with skips, drops and refused moves mixed in, keeps every tile accounted for and every table set valid, and ends with scores that sum to 0.

## Code map (`src/engine`)

Import from `src/engine/index.ts`. Each module has a `*.test.ts` beside it.

| Module | Job |
|---|---|
| `types.ts` | `Config`, `GameState`, `Move`, `Result`, `EngineError`, `Outcome` |
| `config.ts` | `defaultConfig(P)`, `checkConfig`, `tileCount` |
| `tiles.ts` | colour, value, joker, penalty from a tile ID |
| `random.ts` | seeded SHA-256 stream, rejection sampling, Fisher–Yates |
| `sets.ts` | run and group readings, `canonicalSet` |
| `table.ts` | canonical table order |
| `play.ts` | `validatePlay`: conservation, sets, opening meld |
| `jokers.ts` | the optional strict joker rule |
| `setup.ts` | `init(config, seatCount, seed)` |
| `apply.ts` | `apply(state, move)`, turn order, passes |
| `scoring.ts` | going out, stalemate, last one standing |
| `hash.ts` | `serialise`, `stateHash`, `ENGINE_VERSION` |
| `views.ts` | `publicView`, `playerView` |
| `bot.ts` | a weak legal-move finder for property tests and the network simulator |

The shuffle and the initial state hash have fixed test vectors, cross-checked against an independent Python implementation of this document.
