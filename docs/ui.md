# UI

Screens, layout, visual style and assets for the browser client. Pairs with engine.md and net.md.

## Stack

- Vite, React, TypeScript; built as a static site.
- dnd-kit for drag-and-drop (mouse and touch).
- The UI renders from `engine.playerView` and never changes game state directly. It sends a `play` or `draw` to the log layer and re-renders when the log changes.

## Mockup

Static mockup of the game screen: https://claude.ai/artifact/EgGtRPvYJKvgwhbMD8m6bP

One desktop screen (1440 × 900), 4 players mid-game. It's private until shared from its Share menu. It predates the networking design, so it has no connection status, vote prompt or history.

## Screens

1. **Home:** name field, "Create room", and a list of recent rooms kept in this browser.
2. **Lobby:**
   - share link with a copy button;
   - who has joined, with "Not connected" by anyone not connected to this device now;
   - settings: deck (auto from player count, or 6-colour), opening points, pace (live, slow links, by mail);
   - Start, which runs the seed exchange and shows who it's waiting on.
3. **Game:** below.
4. **Result:** scores, Play again (same room, new game, no links: see "Playing again"), and a link to replay the game.

## Local game

A game on one device against bots or by passing the device round, on the real engine: see [`demo.md`](demo.md). It is what `play.html` opens by default; the mock scenarios stay at `#game/<scenario>`.

## Room identity

Rooms have no readable name: they are identified by the secret in their link. The header shows a four-character code derived from the secret (e.g. `K7QM`, no 0/O/1/I/L) and a coloured dot, so players can tell rooms apart and read the code aloud.

## Game screen layout

Two columns on wide screens (1024 px and up). Phones and small tablets get their own landscape layout; see "Phones: landscape only" below.

```
+--------------------------------------------------+-----------------+
| Header: name · room · sync | pool · turn timer    | Players         |
+--------------------------------------------------+  avatar, name,  |
|                                                  |  status, tiles  |
|  Table (felt)                                    |  (current player|
|  sets flow left to right and wrap                |   highlighted)  |
|  each set: tiles + small label (Run · 30)        |                 |
|  set being built this turn: dashed gold outline  +-----------------+
|                                                  | Chat | History  |
+--------------------------------------------------+  messages       |
|  Rack (wood): tiles + one sort button            |  quick replies  |
|  tiles wrap; selected tile lifts with gold ring  |  input + send   |
+--------------------------------------------------+                 |
|              Undo · Reset turn · Draw & pass · Done |               |
+--------------------------------------------------+-----------------+
```

- **Table:** sets in a flowing, wrapping area, not a fixed cell grid. Only sets being built or invalid have a label.
- **Rack:** no heading; before opening, a small note shows progress ("Opening 27 / 30"). It stays sorted; one sort button switches between number order (777) and colour order (789). See "Less clutter" and "Sorted rack and scroll hints".
- **Actions:** Done is the primary button; Draw & pass is secondary; Undo and Reset turn are icon buttons.
- **Turn indicator:** a gold pill in the header with a countdown, and a gold ring on the current player.

## Less clutter

**Requirement.** The screen shows only what a player needs to act on right now. Anything that is always the same, or repeats something shown elsewhere, goes; details stay one tap away. The owner asked for less clutter on 2026-12-09.

**Phone landscape is the test bed.** Design and check at 844 × 390 first, the tightest screen we support, then carry the same rules to wide screens. Every browser test below runs at 844 × 390 and again at 1440 × 900.

**Acceptance criteria.** Unit tests in `src/ui/model/model.test.ts` (labels), browser tests in `e2e/declutter.spec.ts`.

- **AC-UI-17** **Set labels only when they matter.** A set on the table shows a label only while it is being built this turn ("27", gold) or when it isn't valid ("Not a set", red). Settled sets show no label.
- **AC-UI-18** **One status chip in the header.** The room code and the connection state share one chip: a coloured dot and the code. Words appear only when something is wrong ("Syncing…", "Offline…"); "Synced" is never written out. Tapping the chip shows the room code and each connection.
- **AC-UI-19** **The header has no wordmark during a game.** The logo is shown on the joining screens and the kit, not in the game header.
- **AC-UI-20** **A quieter rack.** No "Your rack · 14 tiles" heading. Before opening, a small progress note ("Opening 27 / 30") sits on the rack; after opening there is no heading line at all. Sorting is one button that switches between number order and colour order.
- **AC-UI-21** **Icon buttons for the small actions.** Undo and Reset turn are icon buttons, labelled for screen readers and with a tooltip. Draw & pass and Done keep their words.
- **AC-UI-22** **One reason at a time.** The reason Done is off ("Fix the sets marked red") appears only after the player has moved a tile, and never repeats what the rack already says (the opening total).
- **AC-UI-23** **No "placed this turn" dots.** The gold dashed outline already marks what's new.
- **AC-UI-24** **Player rows say only what's unusual.** A row shows a status only for the player on turn ("Thinking", "Hasn't seen it yet"), the next player, and players who are away, offline, left, or haven't opened. Plain "Waiting" is not shown. Since "Scoreboard and history table", the status is an icon labelled with these words.

Not changed: the per-colour markers under numerals (needed for colour-blind players), the turn pill and its countdown, and the pool count (kept, smaller).

## Design pass 2

**Requirement.** Six changes from the design review of 2026-12-09, which the owner asked for in full. Designed at phone landscape first, as before.

**Acceptance criteria.** Unit tests in `src/ui/model/scoreboard.test.ts` and `src/ui/model/result.test.ts`; browser tests in `e2e/design2.spec.ts` (game-screen criteria at 844 × 390 and 1440 × 900).

*Scoreboard*

- **AC-UI-25** **Tap to explain.** Tapping a player's row opens one line under it with the words: their status if they have one, tiles left and points played ("Not opened yet · 16 tiles left · 0 points played"). Tapping again closes it; one row is open at a time. Phones have no hover, so this is how the icons are learned.
- **AC-UI-26** **Tiles left is the number that matters.** The game is won by emptying your rack, so tiles left is the larger, brighter number and points played is smaller and muted. The active player (or players) with the fewest tiles has a crown icon labelled "Fewest tiles" in place of an empty status. When everyone still in the game holds the same number, nobody is ahead and nobody gets a crown. (Phones have no points column: AC-UI-9.)

*Motion*

- **AC-UI-27** **Tiles land.** A tile that arrives on the table (placed by you, or by another player's move) plays a short landing animation. Tiles already on the table when the screen opens don't.
- **AC-UI-28** **A set shows when it becomes valid.** A set being built flashes once when it turns into a valid set.
- **AC-UI-29** **The turn passing is visible.** The turn pill animates when the turn moves to another player.
- **AC-UI-30** **Reduced motion is respected.** With the system's "reduce motion" setting on, none of these animations play.

*Buttons*

- **AC-UI-31** **Draw & pass needs two taps.** The first tap changes the button to "Tap again to draw" for 3 seconds; the second tap draws and passes. After 3 seconds it goes back. A slip of the thumb can't end a turn. The words fit inside the button at 844 × 390.

*Table*

- **AC-UI-32** **Sets sit in the middle of the felt.** While the sets fit, they are centred on the table, both ways, like tiles in the middle of a real table. When they don't fit, they start from the top and the table scrolls.

Not built: dragging whole sets to any spot on the felt. The engine stores the table as a canonical list of sets with no positions (engine.md), so positions would either be private to each player or need a change to the move format. That is a protocol decision for net.md, not a UI one.

*The rest of the game* (ui.md, "Screens")

- **AC-UI-33** **Home** (`#home`): name field, Create room, and recent rooms (code, players, when). Works in portrait.
- **AC-UI-34** **Lobby** (`#lobby`): the room link with Share and Copy, who has joined, settings (deck, opening points, pace) that only the creator's device can change, and Start. After Start it shows who it is waiting on. Works in portrait.
- **AC-UI-35** **Result:** when the snapshot has a result, the game screen is replaced by the result: the winner's name, why the game ended, every player's score in rank order (winner first, positive; losers negative), and Rematch and Replay buttons. `#game/over` is a demo. Works in portrait.
- **AC-UI-36** **Scores are ranked.** Rows are ordered by score, highest first; ties keep seat order.

## Phones: landscape only

**Requirement.** On screens narrower than 1024 px the game screen is played in landscape only, and the board (the table and the rack) gets as much of the width as possible. The table needs the width, and a phone held sideways fits the table, the rack and the buttons on one screen. Chat and history open in place of the board, so they don't take room from it.

The breakpoint is the width of the viewport: below 1024 px is "phone", 1024 px and up is "wide". Phone mode is portrait when the viewport is taller than it is wide.

The owner chose this layout from sketches on 2026-12-24. It replaces the tab rail on the left, the 200 px sidebar with history in it, and the buttons beside the rack: together they left the rack 388 px of an 844 px screen, enough for 16 tiles.

```
+--------------------------------------------------+---------+
| Room · Chat (2) · History      Pool · turn · out | Players |
+--------------------------------------------------+ (scroll)|
| Table (scrolls)                                  |         |
|                                                  |         |
|                                                  +---------+
+--------------------------------------------[sort]+ Un | Re |
| Rack (full width, 2 rows, scrolls)               | Draw    |
|                                                  | Done    |
+--------------------------------------------------+---------+
```

**Acceptance criteria.** Unit tests in `src/ui/model/screen.test.ts`, browser tests in `e2e/landscape.spec.ts`, at 844 × 390 (a common phone held sideways) unless they say otherwise.

- **AC-UI-1** Below 1024 px wide, in portrait, the game screen shows only "Turn your phone sideways", with nothing of the game visible or tappable behind it.
- **AC-UI-2** Turning to portrait and back keeps the player's arrangement (placed tiles, selection) and the open view (game, chat or history).
- **AC-UI-3** The header, the table, the rack and all four action buttons (Undo, Reset turn, Draw & pass, Done) are inside the viewport without scrolling the page. The table, the rack and the players list scroll inside themselves when full.
- **AC-UI-4** The table and the rack are both at least 700 px wide, and the rack shows 28 tiles without scrolling.
- **AC-UI-5** Draw & pass sits above Done in the right-hand column, both the full width of the column and at least 48 px tall. Undo and Reset turn sit side by side above them.
- **AC-UI-6** Two icon buttons in the header, Chat and History, open that view in place of the table and the rack. The header and the players stay. Tapping the button again, or "Back to game" (which takes the place of the action buttons), returns to the game.
- **AC-UI-7** The Chat button shows the number of unread messages from other players; opening the chat clears it.
- **AC-UI-8** Rows in the History view are at least 36 px tall, to tap with a thumb. Tapping a turn, even the one last looked at, returns to the game with the table as it was after that turn (AC-UI-43).
- **AC-UI-9** The players column shows, per player, avatar, name (six letters fit; longer names are cut with an ellipsis), and tiles left. The status icon is a badge on the avatar. Points played are not a column; they are in the line that opens when a row is tapped.
- **AC-UI-10** Tiles are at most 32 × 46 px (the smallest size step).
- **AC-UI-11** At 1024 px and up there are no Chat and History buttons in the header and no rotate prompt; chat stays in the sidebar beside History, and the buttons stay under the rack.
- **AC-UI-12** Only the game screen is locked to landscape. The joining screens and the kit page work in portrait, because they're read on a phone held normally.

The layout keeps clear of the notch and the home indicator (`env(safe-area-inset-*)`). That can only be checked on a real phone.

Not in scope yet: locking the orientation through the browser (`screen.orientation.lock` only works in full screen or an installed app, and not on iOS). Revisit with the installable app (`vite-plugin-pwa`, manifest `orientation: landscape`).

## Sorted rack and scroll hints

**Requirement.** The rack is tidy without the player asking, and a player can see when there is more to scroll to. Asked for by the owner on 2026-12-24.

**Rules.** The rack has a sort order: by number (the default when a game opens), by colour, or by hand. While it is by number or by colour, every tile that joins the rack (drawn, taken back from the table, undone) goes to its sorted place. Dragging a rack tile to a different spot among the rack tiles switches to by hand: the rack then stays as the player left it, with new tiles at the end, until they tap the sort button. The sort button names the order a tap gives: by colour while sorted by number, otherwise by number.

**Acceptance criteria.** Unit tests in `src/ui/store.test.ts`, browser tests in `e2e/board.spec.ts`.

- **AC-UI-13** When a game opens, the rack is sorted by number, jokers last.
- **AC-UI-14** While the rack is sorted, a drawn tile and a tile taken back from the table go to their sorted place. Undo only takes back changes to the table: sorting or rearranging the rack is never an undo step, and Undo keeps the rack's order.
- **AC-UI-15** Dragging a rack tile next to another rack tile keeps the player's order: later draws go at the end and nothing re-sorts until the sort button is tapped. Dropping a tile back where it was changes nothing.
- **AC-UI-16** The table, the rack and the phone players list fade out at the top or bottom edge exactly when there is more to scroll to on that side.

## States that come from the network

These are new since the mockup. Each one maps to something in net.md.

| State | Where | What the player sees |
|---|---|---|
| Sync | Header | "Synced", "Syncing…", or "Offline: moves will send when you're back". Details list each relay |
| Player presence | Players list | Online, away, or "last seen 3 h ago" |
| Has seen the turn | Current player's row | "Thinking" once they've received the turn; "Hasn't seen it yet" before |
| My move, sending | Table | Faint overlay until at least one relay accepts it |
| My move, settled | History | A tick once a majority of seats has built on it. The next player building on it isn't enough: net.md ("Simulator findings") shows a split can undo such a move |
| Skip vote | Banner | "Maya's time is up. Skip her turn?" with the vote count (3 of 6). Auto-votes by default; can be set to ask |
| My turn was skipped | Banner | "Your turn was skipped while you were away. You drew a tile." |
| History changed | Banner | "The game caught up with moves you hadn't received", and the table animates to the new state. Rare |
| Two moves for one turn | History | A warning on that player's entry: "made two different moves for turn 14" |
| Waiting, by mail | Table | "Waiting for Sam (2 h)". No countdown when the pace has no timer |
| Joining | Full screen | Progress: connecting to relays, loading the game, verifying |

- **Local validation is instant.** The client runs the engine on the player's arrangement and marks invalid sets as they build, without waiting on the network. Every other peer runs the same check, so a move the client accepts will be accepted everywhere.
- **Our own move coming back is not a surprise.** The engine stores sets in canonical order, so the table we sent can return rearranged; compare tables ignoring order before showing "the table changed".
- **Rebasing a turn:** if the table changes under a player who is mid-arrangement (their turn arrived late, or the history changed), keep their rack arrangement, reset the table to the new state, and say so.
- **Notifications:** a browser notification and a sound when it becomes your turn, if the tab is open or in the background. A closed tab can't be notified; see net.md.

## Joining without a relay

For the no-relay option in net.md, players pass two links by hand. The aim is that nobody has to understand what the links are.

**One rule everywhere:** open the link you were sent, and the app shows one big button for what to send back.

| Step | Who | Screen |
|---|---|---|
| 1 | Joiner opens the room link | "Ask to join": one button that opens the phone's share sheet with the join request, plus Copy and Show QR |
| 2 | Any member opens the request | "Let Sam in?": one button that shares the welcome link back. Shows Sam's name so it's clear who is joining |
| 3 | Joiner opens the welcome link | The new tab says "Connected. Go back to your game tab" and the game tab lights up |
| 4 | Automatic | "Connecting you to the others… 3 of 5", then the lobby or the game |

- **Waiting state:** after step 1 the joiner sees "Waiting for someone to let you in", with a ring showing how long the request is still good and a one-tap "Make a new request" when it runs out.
- **Paste button:** always visible on the waiting screen, for chat apps that open links in their own browser. A welcome link opened where no tab is waiting (that chat app's browser) says "Paste this into your waiting tab" with a Copy link button.
- **One tab per room:** a second tab of the same browser in the same room says "This room is open in another tab" and plays nothing (net.md, "The browser shell").
- **In person:** "Show QR" and "Scan" on both sides, so two scans replace two messages.
- **Rejoining:** the same screens, worded "Rejoin" and "Let Sam back in?".
- **Leaving:** a warning before closing or refreshing during a live game: "You'll need a new link from someone to get back in."
- **Failure:** "Couldn't connect to Maya directly. Try Wi-Fi instead of mobile data, or ask someone else to let you in."
- **Move links (play at different times):** after a move with nobody online, the Done button becomes "Send your move", which shares the move link. Opening one shows the move being played on the table.

## History and replay

The game is a log, so these cost almost nothing:

- A History tab beside Chat (on phones, a view of its own opened from the header): a table with one row per turn. See "Scoreboard and history table".
- Tapping a row shows the table at that point. That view is read-only: taps and drops do nothing to the live table until "Back to now".
- Replay from the result screen.

## Playing again

**Requirement.** After an online game, the same group can play the next one from the result screen without passing any links. Asked for by the owner on 2026-12-26. The rules are in net.md, "Playing again". This is a rematch; watching the finished game back (Replay) is separate.

**Rules.**

- The result screen's Rematch button is labelled "Play again". Tapping it marks you as in; the button then reads "You're in" and can't be tapped again.
- Under the button, one line says who is in and who it is waiting for: "Maya and Sam are in · waiting for Ana". A player who isn't connected is shown as such: "Ana isn't connected".
- When everyone from the last game is in, the next game starts by itself and the game screen replaces the result.
- Once you are in and at least one other player is, a second button, "Start with 3", starts without the rest. Players left out see "The next game started without you" and can watch it.
- A player who closed the tab and comes back with the room link sees the result of the last game, or the next game if it has started, after the usual rejoin.
- "Back to lobby" keeps the room and its connections, for changing the rules or seats. The lobby shows until the next game starts; there, the creator's Start begins a fresh game seating everyone who joined (net.md, "Playing again" › "How it is built"). Others in the lobby move to it.
- A local game keeps its own Rematch (`demo.md`), which never needed links.

**Acceptance criteria.** Browser tests in `e2e/again.spec.ts`, three players in one room with a tiny deck; the status line has a unit test in `src/ui/model/rematch.test.ts`.

- **AC-UI-45** The result screen of an online game shows "Play again", and after a tap "You're in", with a line naming who is in, who it is waiting for and who isn't connected.
- **AC-UI-46** When every player from the last game has tapped Play again, every tab shows the new game's game screen, and no tab showed a link, a code or a joining screen on the way.
- **AC-UI-47** "Start with N" appears only once you and at least one other player are in, N counting the players who are in; a player left out sees that the next game started without them.
- **AC-UI-48** "Back to lobby" opens the lobby of the same room with everyone still connected.

## Scoreboard and history table

**Requirement.** The non-chat part of the sidebar reads as a scoreboard: icons and numbers instead of sentences. The players list becomes a score table, and history becomes a table of turns. Asked for by the owner on 2026-12-09; designed at phone landscape first (then a 200 px sidebar), like "Less clutter".

**Points.** A move's points are the table's total after the move minus its total before, counting each set as `checkSet` scores it (a joker counts as the tile it stands for). A player's points are the sum over their moves this game. Draws, passes and skips score 0.

**Acceptance criteria.** Unit tests in `src/ui/model/scoreboard.test.ts`, browser tests in `e2e/scoreboard.spec.ts` (at 844 × 390 and 1440 × 900). On phones the score table is slimmer and has no points column (AC-UI-9).

- **AC-UI-37** **Score table.** The players section is a table with one row per player: avatar and name, a status icon, tiles left in their rack, and points played this game (see "Design pass 2" for how the two numbers are weighted). The tiles and points column headers are icons, labelled for screen readers.
- **AC-UI-38** **Status as an icon.** On turn: timer (gold). Up next: arrow. Hasn't opened: lock. Away: moon. Offline: no-signal. Left: door. Each icon has the words as its label and tooltip ("Thinking", "Last seen 3 h ago"…). An ordinary waiting player has no icon.
- **AC-UI-39** **Points add up.** Each player's points are the sum of their moves' points from history.
- **AC-UI-40** **Order and highlight.** Rows keep the players-list order (turn order; current and next pinned on top from 7 players). The current player's row is highlighted.
- **AC-UI-41** **History table.** One row per turn, newest first: turn number, the player's avatar, an action icon, tile change (−3 for 3 tiles played, +1 for a draw), points (+27), and a tick once settled or a warning icon for a conflict. No sentences.
- **AC-UI-42** **Action icons.** Played, opened, drew, passed, skipped and left each have their own icon, labelled with the words ("Maya played 4 tiles").
- **AC-UI-43** **Tap to look back.** Tapping a history row shows the table after that turn, as before.
- **AC-UI-44** **Rows stay on one line.** At 844 × 390 neither table wraps a row onto two lines.

## Scaling to 10 players

- **Players list:** compact rows (about 44 px) for 7 or more players. The current player and whoever is next stay pinned at the top.
- **Table:** up to 268 tiles. Tiles shrink in steps (46 × 64, then 38 × 54, then 32 × 46) as the table fills, then the table scrolls.
- **Rack:** wraps to 2–3 rows, then scrolls.
- **Six colours:** needs two more numeral colours that differ in lightness, e.g. green `#15803d` and purple `#7e22ce`, and the per-colour marker becomes required.
- **Waiting:** show what the current player is doing (the optional live preview), an "up next" alert, and a sound at turn start.

## Visual style

| Token | Value | Use |
|---|---|---|
| Background | `#0f1a14` | Page |
| Sidebar | `#142219` | Sidebar background |
| Border | `#22332a` / `#2b3d31` | Dividers, outline buttons |
| Text | `#eef3ec` | Primary text |
| Muted text | `#a9b8ad` | Labels, secondary text |
| Felt | `#1f6b45` → `#0c2418` | Radial gradient; alternatives `#1d4f7a`, `#7a2433`, `#3b3f46` |
| Rack wood | `#7a5532` → `#5d3f24` | Vertical gradient |
| Accent (gold) | `#f2c86b` | Turn, selection, primary button |
| Tile face | `#fbf7ee` → `#efe7d4` | Vertical gradient; bottom edge `#cbbf9f` |

### Tile numeral colours

| Colour | Hex |
|---|---|
| Blue | `#1d4ed8` |
| Orange | `#b45309` |
| Red | `#b91c1c` |
| Black | `#1c1917` |

Red and orange are close in lightness and hard to tell apart for colour-blind players. Each colour has a small marker under the numeral, always shown: blue circle, orange triangle, red square, black bar, green diamond, purple plus.

### Type

- UI text: Manrope (400–800).
- Tile numerals: Rubik 700/800.
- Both from Google Fonts (OFL).

### Tile spec

- 46 × 64 px, 8 px corner radius.
- Shadow: `0 3px 0 #cbbf9f, 0 6px 12px rgba(0,0,0,.35)`.
- Numeral 27 px.
- Joker: a red star icon (inline SVG), not an emoji.
- Selected tile: `translateY(-10px)`, 3 px gold outline, deeper shadow.

## Interaction

- Drag-and-drop, plus tap-to-select then tap-to-place for phones and keyboard users.
- On touch screens a drag starts with a press-and-hold (about 0.2 s), so a swipe that begins on a tile scrolls the table or rack instead of moving the tile. With a mouse a drag starts after a few pixels.
- Tapping a tile while another is selected places the selected tile next to it. If that isn't allowed (a tile that started the turn on the table can't go back to the rack), the tapped tile becomes the selection.
- A selected rack tile stays selected when other players move.
- Drop a tile on empty table space to start a new set.
- A joker's place in a run decides what it stands for, so runs keep the order the player gives them; groups auto-sort.
- Sounds on tile placement, valid and invalid sets, your turn, and a win.

## Assets and sources

| Need | Source | License |
|---|---|---|
| Lobby, chat, dialogs, buttons | shadcn/ui (https://ui.shadcn.com/) | MIT |
| Felt and wood textures, UI panels, sounds | Kenney (https://kenney.nl/assets) | CC0 |
| Icons | Lucide (https://lucide.dev/) or game-icons.net (https://game-icons.net/) | ISC / CC BY 3.0 (credit the artist) |
| Fonts | Google Fonts: Manrope, Rubik | OFL |
| Tiles, rack, table | Own CSS | Own |
| Tile images from rummix | github.com/jplozf/rummix | MIT |

Don't copy UI, tile art or layout from the official app, rummikub.io or the unlicensed open-source repos (ilov3/rummikub, Nerolithos/Rummikub). Use them as visual references only.

## Reference projects

- **ilov3/rummikub (React + boardgame.io):** a plain white cell grid for table and rack, round avatars with tile-count badges and a ring timer, and buttons for sort, End, Undo and Redo. A useful feature checklist. No license.
- **Nerolithos/Rummikub (vanilla JS):** live demo at https://rummi.nero-lithos.com/. A CSS 3D perspective table and AI opponents. No license.

## Later

- Emotes and reactions over chat.
- A colour-blind palette toggle.
- Update the mockup with the network states above.
