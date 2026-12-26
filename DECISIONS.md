# Decisions

One place to see what has been decided, why, and where the detail lives. The docs in `docs/` stay the source of truth: if a row here and a doc disagree, the doc wins and this file gets fixed. Add a row when the owner decides something; move an open question to "Made" once it is settled, keeping its number, and carry it into the doc it points to.

Dates are when the decision was made or first written down, as far as the docs and git history show.

## Made

### Project and process

| # | Decision | Why | Where | Date |
|---|---|---|---|---|
| D-1 | A fresh design, not bound to the original `rummix` Go repo | rummix is a Fyne desktop GUI; the goals (browser, 2–10 players, no server) need a different shape | `docs/handoff.md` | 2026-10-31 |
| D-2 | No infrastructure of ours: a static site on GitHub Pages, deployed by a GitHub Action | Free, nothing to run, a preview for every change | `docs/stack.md`, `.github/workflows/pages.yml` | 2026-11-12 |
| D-3 | TypeScript everywhere, strict, one package | Shared types between engine, log and UI | `docs/stack.md` | 2026-12-09 |
| D-4 | Pure core, thin shell: `src/engine` and `src/net` touch no browser APIs | They run in Node, so the engine and the 10-peer simulator test deterministically | `AGENTS.md`, `docs/stack.md` | 2026-12-09 |
| D-5 | Spec first, then tests, then code, with numbered acceptance criteria checked by `pnpm trace` | Gates a script can check decide whether agent work is done, not the agent's own say-so | `docs/workflow.md` | 2026-12-09 |
| D-6 | The Stop hook runs `pnpm verify` (no build); the build is left to `pnpm check` and CI | Keeps the local loop fast as the app grows | `docs/workflow.md`, `.claude/settings.json` | 2026-12-10 |
| D-7 | The UI is designed by a non-coder (the owner's brother) with Claude, in React and Tailwind, with a kit page instead of Storybook | What Claude produces most reliably, and he can check every state on a phone | `docs/stack.md`, `docs/ui.md` | 2026-11-12 |

### Rules (engine)

| # | Decision | Why | Where | Date |
|---|---|---|---|---|
| D-8 | Tile set scales with players: `copies = ceil(P/2)`, `jokers = 2(copies − 1)`, 4 colours, 1–13 | One formula for 2–10 players that matches the official 4- and 6-player sets | `docs/engine.md`, "Scaling formula" | 2026-11-12 |
| D-9 | `openingPoints` defaults to 30; 0 turns the opening rule off | The official rule by default, with an easy mode | `docs/engine.md`, "Rule options" | 2026-12-09 |
| D-10 | The strict joker rule is an option, off by default | Most digital versions don't enforce it; any final valid table is allowed | `docs/engine.md`, "Rule options" | 2026-12-09 |
| D-11 | A stalemate tie goes to the seat earliest in `order` | The rulebook doesn't say; it has to be deterministic | `docs/engine.md`, "End of game and scoring" | 2026-12-09 |
| D-12 | Not supported: runs wrapping 13 to 1, drawing 2 after opening | House rules, not the official game | `docs/engine.md` | 2026-12-09 |
| D-13 | Changing rules or the state format bumps `ENGINE_VERSION` and the fixed vectors | Every peer must compute the same `stateHash` | `AGENTS.md`, `src/engine/hash.ts` | 2026-12-09 |

### Networking

| # | Decision | Why | Where | Date |
|---|---|---|---|---|
| D-14 | Game state is a signed, append-only move log that every browser replays with the same engine. No host | No single point of failure: any surviving copy recovers the game | `docs/net.md` | 2026-11-12 |
| D-15 | Messages use the Nostr event format (NIP-01), signed with `nostr-tools`, even without relays. Event kind 7411 for durable messages | IDs and Schnorr signatures for free, and relays can be added later without changing the log | `docs/net.md`, "Messages are Nostr events", "Implementation notes" | 2026-12-09 |
| D-16 | Fork choice: the longest valid chain wins; at equal length a real move beats a vote node, then the lower ID | The same events always give every peer the same history | `docs/net.md`, "Which history wins" | 2026-11-12 |
| D-17 | Skip, drop and rekey need votes from more than half of all active seats | Two halves of an even split can't both act; the game pauses instead | `docs/net.md`, "Votes" | 2026-11-12 |
| D-18 | A move counts as settled once a majority of seats have played on top of it, not just the next player | The simulator showed the weaker wording fails in a split | `docs/net.md`, "Simulator findings" 1 | 2026-12-10 |
| D-19 | Events waiting for a missing parent are kept only from seated signers, at most 4,096 per signer | Someone with only the room link can't fill every peer's memory | `docs/net.md`, "Implementation notes" | 2026-12-10 |
| D-20 | Working assumption: transport option B, no relay, with hand-passed request and reply links | No outside service but STUN. Confirmed as the first build by O-1 | `docs/net.md`, "Option B" | 2026-11-12 |
| D-21 | Secrecy level 1 (racks hidden in the UI only) for now | Costs nothing and works with any delay. Levels 2 and 3 are documented upgrades. Confirmed by O-2 | `docs/net.md`, "Secrecy" | 2026-11-12 |
| D-22 | Rooms have no readable name: a 128-bit secret in the URL fragment, shown as a four-character code | Fragments never reach the server; the code is easy to read aloud | `docs/net.md`, "Rooms and identity"; `docs/ui.md`, "Room identity" | 2026-12-09 |
| D-35 | Play again without links: a room outlives its games, the connections stay open after a result, and the next game is a new `genesis` (with `after`) sent over them. A player who closed the tab still needs the usual rejoin. Spec approved by the owner 2026-12-26 | The owner asked for a rematch that doesn't need links passed again | `docs/net.md`, "Playing again"; `docs/ui.md`, "Playing again" | 2026-12-26 |
| D-36 | The first online build: rooms with the creator's key in the link, request and welcome links with a membership proof, sync and introductions over data channels, IndexedDB storage, a network `GameSource`. Pure parts in `src/net`, the browser shell in `src/app/online` | Handoff step 4, the next build step | `docs/net.md`, "The first online build" | 2026-12-26 |
| D-23 | The engine plugs into the log through `GameRules` (`src/net/log/rules.ts`) | The log was built and simulated before the engine; PR #8 (merged 2026-12-26) swapped the toy game for the real one: `src/net/log/engine-rules.ts` | `docs/net.md`, "Implementation notes" | 2026-12-10 |

### Stack

| # | Decision | Why | Where | Date |
|---|---|---|---|---|
| D-24 | Vite, React 19, Tailwind 4, Zustand, `@dnd-kit/core`, `@noble/hashes`, `zod`, Vitest, `fast-check`, Playwright, Biome, pnpm | One job each, few dependencies | `docs/stack.md` | 2026-11-12 |
| D-25 | Ruled out: boardgame.io (single host), PeerJS (one signalling server), Automerge/Yjs (can't enforce turn order), forking ilov3/rummikub (no licence), `@dnd-kit/react` (pre-1.0) | Each conflicts with a goal above | `docs/stack.md`, "Not using" | 2026-11-12 |
| D-26 | No router: hash routes in `play.html` | A few screens don't need one, and the room secret lives in the fragment | `docs/stack.md`, `src/app/routes.ts` | 2026-12-09 |
| D-27 | shadcn/ui only when the first real dialog or menu is needed | The first passes needed only hand-written buttons and tabs | `docs/stack.md` | 2026-12-10 |
| D-28 | Exact dependency versions, checked on npm before adding | Reproducible builds | `AGENTS.md` | 2026-12-09 |

### Screens

| # | Decision | Why | Where | Date |
|---|---|---|---|---|
| D-29 | Phones (under 1024 px) play the game screen in landscape only, with the board as wide as possible; chat and history open in place of the board | The table needs the width; chosen by the owner from sketches | `docs/ui.md`, "Phones: landscape only" | 2026-12-24 |
| D-30 | Less clutter: show only what a player acts on now; details one tap away | Asked for by the owner | `docs/ui.md`, "Less clutter" | 2026-12-09 |
| D-31 | The rack sorts itself by number unless the player arranges it by hand; rack order is never an undo step | Asked for by the owner | `docs/ui.md`, "Sorted rack and scroll hints" | 2026-12-24 |
| D-32 | Per-colour markers under numerals, always shown | Red and orange are hard to tell apart for colour-blind players | `docs/ui.md`, "Tile numeral colours" | 2026-12-09 |
| D-33 | A local game on one device (bots and pass-and-play) on the real engine is what `play.html` opens by default | A playable demo before the network is wired in | `docs/demo.md` | 2026-12-10 |
| D-34 | A local game has no chat, room code or connection state | Everyone is at one device | `docs/demo.md`, "Playing" | 2026-12-24 |

### Settled by the owner, 2026-12-26

These were the open questions O-1 to O-11. They keep their numbers. The settled parts are now written into the docs they point to; what still needs a spec is in "Open" below. Where a row says "Note", that part is Claude's reading of the answer, not the owner's words.

| # | Question | Decision | Where it goes |
|---|---|---|---|
| O-1 | Which transport first? | **Option B, no relay**: hand-passed request and reply links. Relays or an introducer can come later | `docs/net.md`, "Open decisions"; `docs/handoff.md` |
| O-2 | Secrecy target | **Level 1 for now** (racks hidden in the UI only). Levels 2 and 3 stay documented upgrades | `docs/net.md`, "Secrecy" |
| O-3 | Default pace | **Live, 2-minute turns.** Slow links and by mail are lobby options | `docs/net.md`, "Timers and slow links" |
| O-4 | Commit-and-reveal of the seed in the first build? | **Later.** The first build puts the seed in `genesis` | `docs/net.md`, "Starting a game" |
| O-5 | Carriers that need an account | **Not now.** A FaaS function (e.g. Cloudflare Workers) is the choice for a backup later | `docs/handoff.md`, "Open decisions"; `docs/net.md`, "Possible later" |
| O-6 | Should rekey need every other active seat? | **Keep the majority vote in the protocol.** Cheating between friends isn't the worry; booting people for no reason is, and **the UI is the guard**: drop and rekey are offered only for a player who is away, and skip only once their turn time has run out. **Rejoining after a full drop-out should be as easy as possible**: the owner suggests a user ID plus the game link let a person back in as themselves. Note: today a `drop` is final and returns the rack to the pool, so rejoining after one needs a protocol change, and anyone holding the user ID and link could take the seat. Both need a spec | `docs/net.md`, "Votes", "Rejoining", "Simulator findings" 5; `docs/ui.md` |
| O-7 | Stronger bots? | **Yes, a bit stronger**: simple table rearranging, so games against bots feel real | `docs/demo.md`, `src/engine/bot.ts` |
| O-8 | Keep the local game once online play works? | **Keep practice against bots; drop pass-and-play** at that point | `docs/demo.md` |
| O-9 | Scoring for "last one standing" | **Keep all zeros**: the winner is recorded and nobody's score changes | `docs/engine.md`, "End of game and scoring" |
| O-10 | A win made while disconnected can be lost if the others already skipped that player | **In timed games, nothing special:** a disconnected player has simply run over their time, and the skip stands. **It only matters in untimed games.** Note: with no timer, a skip can come only from a vote, which the O-6 guard limits to players who are away; how the result screen shows an unconfirmed win there is still to spec with by-mail play | `docs/net.md`, "Simulator findings" 6 |
| O-11 | How the designer gets Claude access | **His own free Claude account** | `docs/handoff.md`, "For the UI designer" |

## Open

Nothing is waiting on the owner right now. Questions the 2026-12-26 answers open up, to settle when their spec is written:

| # | Question | Notes | Where |
|---|---|---|---|
| O-12 | How does a person rejoin as themselves after a full drop-out, from a user ID and the game link? | Needs: un-dropping a seat (or never dropping it, only skipping), what happens to the rack that went back to the pool, and what stops someone else with the same ID and link | `docs/net.md`, "Rejoining", "Votes" |
| O-13 | How long is "away" before drop or rekey is offered? | Per pace mode, like `T` and `G` | `docs/net.md`, "Timers and slow links"; `docs/ui.md` |
| O-14 | In an untimed game, how does the result show a win that could still be undone? | From O-10 | `docs/ui.md`, result screen |
| O-15 | Should a room keep a running score across the games played in it? | Comes up with Play again (D-35). Not in the spec yet | `docs/ui.md`, "Playing again" |
| O-16 | Give up on a direct connection after 20 s, or keep retrying? | Decide after the phone tests (risks 2 and 3) | `docs/net.md`, "The first online build" |
| O-17 | Offer a watcher who joined after the start a seat in the next game automatically? | Ties in with Play again | `docs/net.md`, "The first online build" |
