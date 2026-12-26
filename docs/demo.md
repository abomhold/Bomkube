# Local game: the playable demo

A whole game on one device, with the real engine behind the real game screen. It is for trying the game before the network layer is wired in: one person against bots, or several people passing one device around, or a mix. It must not pretend to be a network game: nothing is signed, sent or synced, and no other device ever sees it.

Opened at `play.html` (no fragment) or `play.html#play`.

## Scope

- In: a setup screen, a game that follows `engine.md` exactly (same engine code the network game will use), bot seats, pass-and-play seats, the result and a rematch, and picking the game up again after a reload.
- Out: playing between devices (`net.md`; the handshake test page is still the only network code that runs in a browser), turn timers, skip votes, chat between devices, replay of a finished game.

## Requirements and rules

### Where the code lives

`src/local/` holds the pure part: it imports the engine and the UI contract (`src/ui/contract.ts`), touches no DOM, and takes its clock, randomness and storage from the caller. The screens are in `src/ui/screens/local/`, and `src/app/LocalPlay.tsx` joins them to the browser (`crypto.getRandomValues`, `localStorage`, timers).

### Setup

- 2 to 10 seats. Seat 0 is a person. Every other seat is a bot or another person on this device.
- Each seat has a name of 1 to 20 characters after trimming.
- The tile set is the engine's default for the number of seats (`engine.md`, "Scaling formula"). The opening rule can be Off (0), 30 or 50 points; 30 is the default. The strict joker rule stays off.
- The seed is 16 random bytes from the caller. The same setup and seed always deal the same game.

### Playing

- The engine is the only judge. The game screen's instant checks (which sets are valid, whether Done is allowed) come from the engine's own `canonicalSet` and `validatePlay`, so the screen never allows a move the engine refuses, or the other way round.
- A bot seat moves by itself a short moment after its turn starts (`engine/bot.ts`: it melds sets it holds, lays single tiles onto the ends of table sets, and otherwise draws). If a bot's move is ever refused, it draws instead, so the game can't get stuck.
- The game has no turn timer and nobody is skipped.
- History: every move is listed with what it did. A play's points are the table's total after the move minus before. Every entry counts as settled, because there is no network to undo it.
- With the opening rule off, nobody is shown as "not opened".
- There is no chat and no room: everyone is at this device, so the screen has no chat panel, chat button, room code or connection state, during the game or on the result. History stays.

### Pass and play

- With one person, the screen always shows that person's rack.
- With two or more people, the screen shows one person's rack at a time. When the turn comes to a person who isn't the one being shown (and at the start of the game), a hand-over screen covers the game: "Pass the device to Maya", with one button to show Maya's tiles. No rack is on screen while it is up.
- The rack is sorted by number again after each hand-over (`ui.md`, "Sorted rack and scroll hints"): a rack order isn't carried from one person's turn to their next.
- When the game ends, the result shows at once, without a hand-over.

### Saving

- After every move the game is saved on the device as its setup, its seed and its list of moves. Loading replays the moves through the engine; if the saved data is malformed, or any move is refused, the save is ignored (never half-loaded).
- Setup offers "Continue game" when there is a save of an unfinished game. Starting a new game replaces it.

### Ending

- The result screen comes from the engine's result. Rematch deals a new game with the same seats and rules and a new seed. "New game" goes back to setup (it takes the place of Replay, which a local game doesn't have).

### The game screen in a local game

- The "Send your move" label on Done is for when every connected peer is lost. A game with no peers at all (this one) shows "Done".
- The header has a Leave button that goes back to setup. The game is saved, so it can be continued.

## Acceptance criteria

- **AC-DEMO-1** A setup needs 2 to 10 seats, a person in seat 0 and a name of 1 to 20 characters in every seat; anything else is refused with a reason.
- **AC-DEMO-2** A new game uses the engine's default tile set for its seat count and the chosen opening points, and the same setup and seed give the same first snapshot.
- **AC-DEMO-3** The set check agrees with the engine: a tile list is a run, a group or invalid exactly when the engine's `canonicalSet` says so, with the same points.
- **AC-DEMO-4** The play check accepts a table exactly when the engine's `validatePlay` accepts it for the player on turn, and names the problem otherwise (no tiles placed, an invalid set, table tiles used before opening, opening too low).
- **AC-DEMO-5** The snapshot shows the viewer their own rack, everyone's tile counts, the pool count, the seat on turn and the table, all matching the engine state.
- **AC-DEMO-6** A person's play or draw is applied only on their turn; a refused play changes nothing.
- **AC-DEMO-7** Bot seats move by themselves after a delay until it is a person's turn or the game ends, and a full game between a person who only draws and bots ends with an engine result.
- **AC-DEMO-8** History lists each move in order with its kind (opened, played, drew, passed), tiles and points, all settled.
- **AC-DEMO-9** With two or more people, a hand-over is pending at the start and whenever the turn reaches a person other than the one shown; the shown rack changes only when the hand-over is accepted. With one person there is never a hand-over.
- **AC-DEMO-10** A saved game loads back to the same snapshot; malformed data or a save with a refused move loads as nothing.
- **AC-DEMO-11** Rematch keeps the seats and rules and takes a new seed.
- **AC-DEMO-12** With the opening rule off, every player counts as opened and a first play is listed as "played".
- **AC-DEMO-13** Done reads "Send your move" only when there is at least one peer and all of them are lost.
- **AC-DEMO-14** `play.html` with no fragment, and `#play`, are the setup route; `#play/game` is the game route (which falls back to setup when there is no saved game).
- **AC-DEMO-15** In a browser: starting a game against bots from setup shows a rack of 14 tiles, drawing gives the turn to a bot and it comes back to "Your turn", Leave goes back to setup, and after a reload "Continue game" brings the same game back.
- **AC-DEMO-16** In a browser: with two people, the hand-over screen shows before any rack, and again after the first person draws.

- **AC-DEMO-17** In a browser: a local game shows no chat, no room code and no connection chip, at phone landscape and wide, and no room code on the result; History is still there.

## Edge cases and examples

| Input | Expected |
|---|---|
| A bot's turn when the page is reloaded | The bot moves after the delay once the game is loaded again |
| A save from a finished game | Not offered as "Continue game" |
| Two people and a bot, person A draws, the bot moves, then person B | Hand-over to B appears after the bot's move; A watched the bot |
| The only other person is next after a person | Hand-over straight away |

## Open questions

None. Settled by the owner on 2026-12-26 (`DECISIONS.md`, O-7 and O-8), to spec when they are built:

- **Bots get a bit stronger:** simple table rearranging, so a game against bots feels real. Today they never rearrange.
- **Once network play works,** the local game stays as practice against bots, and pass-and-play goes.
