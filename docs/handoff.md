# Tile rummy: handoff

A browser-based, multiplayer, Rummikub-style tile game for 2–10 friends, with no server to run. This folder holds the design. The code is in `src/`; what's built is under "Next steps", and what's left is in `TODO.md`.

Owner: Austin Bomhold. Design conversations: 2026-10-31 to 2026-11-12. Handoff compiled 2026-12-09.

## What's in here

| Path | What it is |
|---|---|
| `docs/handoff.md` | This file: status, decisions, open questions, next steps |
| `docs/engine.md` | Rules, tile-set scaling for 2–10 players, deterministic state model, move validation, scoring, tests |
| `docs/net.md` | Networking: requirements, the signed move log, votes and fork choice, timers, secrecy levels, both transport options, risks, build order |
| `docs/ui.md` | Screens, layout, network-driven UI states, the no-relay joining flow, visual tokens, assets and licences |
| `docs/stack.md` | Chosen frameworks and libraries, what was ruled out, repo layout, how a non-coding designer fits in |
| `docs/mockup/game-table.png` | Picture of the game screen mockup |
| `docs/mockup/game-table.html` | The same mockup as a standalone page (opens in any browser; loads Google Fonts) |

The live mockup is at https://claude.ai/artifact/EgGtRPvYJKvgwhbMD8m6bP. It's private until shared from its Share menu.

## Goals

- **No infrastructure of ours.** A static site; free public services only where unavoidable.
- **Minimal effort.** Assemble existing open-source pieces where possible.
- **2–10 players.**
- **Works over very high-latency links**, and tolerates players dropping and coming back.
- **No single point of failure:** as long as one player's copy of the game survives, the game is recoverable for everyone.
- **UI designed by a non-coder** (Austin's brother) working with Claude.

## Decisions made

| Topic | Decision |
|---|---|
| Starting point | Not bound to the original `rummix` Go repo (reviewed 2026-10-31; MIT, Fyne GUI). Fresh design |
| Players | 2–10. Tile set sized from player count: `copies = ceil(P/2)`, `jokers = 2(copies-1)`, 4 colours, 1–13 |
| Game state | A signed, append-only move log. Every browser replays and validates it with the same deterministic engine. No host |
| Consistency | Longest valid chain wins; a move is settled once the next player builds on it. Majority vote (of all active seats) only for skip, drop and lost-key rebind |
| Secrecy | Level 1 (racks hidden in the UI only) for now. Levels 2 (dealer plus audit) and 3 (mental poker) documented as upgrades |
| Discovery | No relay (confirmed 2026-12-26). Players pass a two-way handshake (a link and a return link) through their own chat app. Must be as smooth as possible |
| Stack | TypeScript, Vite, React, Tailwind, shadcn/ui, dnd-kit, Zustand, `nostr-tools` (signing only without relays), `@noble/hashes`, `idb`, `zod`, Vitest, `fast-check`, Playwright. Hosted on GitHub Pages |
| Ruled out | boardgame.io and its P2P add-on (single host), PeerJS (single signalling server), Automerge/Yjs (can't enforce turn order), forking ilov3/rummikub (no licence) |

## Decided on 2026-12-26

These were the open decisions. The owner settled them on 2026-12-26; `DECISIONS.md` has the full list and the questions still open.

1. **Transport:** option B (no relay, hand-passed links) first. Option A (store-and-forward relays such as Nostr) and the intermediate variants (introducer only, introducer plus TURN) stay documented in `docs/net.md` for later.
2. **Secrecy:** level 1 for now.
3. **Default pace:** live (2-minute turns), with slow-link and by-mail modes as lobby options.
4. **Shuffle seed:** in `genesis` for the first build; commit-and-reveal later.
5. **Carriers that need an account:** none for now. If a backup is needed later, it is a serverless (FaaS) function such as Cloudflare Workers, not IPFS.

## Not yet verified

- **How long a WebRTC handshake half stays usable** while a person passes the reply link. This decides how the joining flow must feel. A sandboxed test failed to run (the headless browser hung on WebRTC), so it needs real devices: two phones and a laptop on different networks, with delays of 10 s to 5 min.
- **Links opened inside chat apps' built-in browsers** can't reach the waiting tab. Check the common apps and that the Paste fallback covers them.
- **Public relays keeping our messages** (only matters if option A is chosen).
- **The move-log protocol itself** is an original design, not yet built or simulated. The safety arguments in `docs/net.md` ("Which history wins") need checking with the simulator and property tests.
- **Library versions** in `docs/stack.md` were current on npm on 2026-11-12. Re-check before starting.

## Next steps

1. **Handshake test page** (option B, risks 2 and 3 in `docs/net.md`): a single page that makes a request link, accepts a reply, and reports whether the connection opens, for Austin to try across devices and delays.
2. **Engine and tests** (`docs/engine.md`). Independent of the transport.
3. **Move log, validation and fork choice, with an in-memory 10-peer simulator** (`docs/net.md`). Also independent of the transport.
4. Transport, rooms, start-up, live play. Then votes, presence, move links.
5. UI from the mockup, with a kit page the designer can open on a phone.

Status, 2026-12-26: steps 1, 2, 3 and 5 are built, and the first part of step 4: live play between devices over option B (`docs/net.md`, "The first online build"), from `play.html#online`. A local game (`docs/demo.md`) joins the engine to the UI on one device. Play again (net.md and ui.md, "Playing again") starts the next game over the open connections. Still to do in step 4: votes, presence and move links in the UI, and the phone tests (risks 2 and 3).

## For the UI designer

- Start from `docs/mockup/game-table.png` and `docs/ui.md` (layout, colours, tile spec, the network states table, and the joining screens).
- Design in a Claude chat. Ask for React and Tailwind output so it drops into `src/ui` with little rework.
- He uses his own free Claude account (decided 2026-12-26). API credits can't pay for the Claude apps; a self-hosted chat app on Austin's key or Austin relaying changes were the other options.

## Known gaps in the mockup

- It predates the networking design: no sync status, vote banner, history tab or joining screens.
- The room badge shows a readable name ("amber-otter-42"); rooms are now identified by a secret in the link.
- Red and orange numerals are hard to tell apart for colour-blind players; `docs/ui.md` calls for a per-colour marker.

## References

- Official rules: https://rummikub.com/wp-content/uploads/2019/12/2600-English.pdf
- Six-player edition (160 tiles): https://rulespal.com/rummikub-six-player/rulebook
- Nostr event format (NIP-01): https://github.com/nostr-protocol/nips/blob/master/01.md
- Trystero (introducer-based WebRTC): https://github.com/dmotz/trystero
- ntfy FAQ: https://docs.ntfy.sh/faq/
- Waku JS SDK FAQ: https://docs.waku.org/guides/js-waku/faq
- ilov3/rummikub (reference only, no licence): https://github.com/ilov3/rummikub
- Nerolithos/Rummikub (reference only, no licence): https://github.com/Nerolithos/Rummikub
- rummix (original Go repo, MIT): https://github.com/jplozf/rummix
- Kenney assets (CC0): https://kenney.nl/assets
