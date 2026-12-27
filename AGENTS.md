# Agent guide

Instructions for AI coding agents (and humans) working in this repo. Keep this file short and current: if you change a command, a folder or a rule below, update it in the same commit.

## What this is

A browser-only, Rummikub-style tile game for 2–10 players, with no server. Everything is TypeScript. Two root files track the project, and the design lives in `docs/`, which is the source of truth for behaviour:

- `TODO.md`: what's open, in order, with the next step first. Tick or remove an item in the commit that finishes it.
- `DECISIONS.md`: the decisions made so far, why, and where each is specified; plus the ones still open for the owner. Add a row when the owner decides something.
- `docs/handoff.md`: status, decisions, open questions, build order. **Read first.**
- `docs/engine.md`: rules, tile sets, deterministic state, scoring.
- `docs/net.md`: signed move log, fork choice, votes, transports (option B, no relay, is the working assumption).
- `docs/ui.md`: screens, layout, joining flow, visual tokens.
- `docs/stack.md`: libraries and why.
- `docs/demo.md`: the local game (the playable demo): setup, bots, pass-and-play, saving.
- `docs/workflow.md`: how a change goes from spec to PR, and the gates.

Current state: the engine (`src/engine`), the signed move log and simulator (`src/net/log`, `src/net/sim`) and the game UI (`play.html`) exist. `play.html` opens a playable local game (engine + UI on one device, bots and pass-and-play; `docs/demo.md`). The log runs the same engine through an adapter, and `play.html#online` makes real rooms that connect devices over WebRTC (joining, introductions, the lobby, a game played to the end, and Play again; votes come next). The handshake test page (`index.html`) is still the tool for phone tests.

## Commands

```sh
pnpm install
pnpm check        # lint + typecheck + tests + build. Run before every commit; CI runs the same.
pnpm test         # Vitest, ~5 s (mostly the simulator), Node environment
pnpm test:watch
pnpm typecheck
pnpm fix          # Biome: format and auto-fix lint
pnpm trace        # acceptance criteria in docs/ vs tests (see docs/workflow.md)
pnpm verify       # pnpm check without the build; what the Stop hook runs
pnpm dev          # http://localhost:5173 and your LAN IP (for testing on a phone)
SIM_RUNS=300 pnpm vitest run src/net/sim   # more random schedules than the default 12
pnpm e2e          # Playwright browser tests in e2e/ (builds first). CI runs these after pnpm check
```

## Layout

```
index.html              the handshake test page
play.html               the game: a local game by default (#play), plus #online and #r/<room> (real rooms), #game/<scenario> mock demos, #home, #lobby, #join/<screen>, #kit (the designer's kit page)
src/engine/             pure game rules: no DOM, runs in Node; public API in index.ts, code map in docs/engine.md
src/net/                pure logic: no DOM, no browser-only APIs, runs in Node
  codec.ts              packs a WebRTC SDP offer/answer into a short link code (binary layout, encode/decode)
  sdp.ts                the few SDP fields a code keeps, and rebuilding a minimal SDP from them
  log/                  signed move log: events, validation, votes, fork choice
    rules.ts            GameRules: the seam the engine plugs into
    engine-rules.ts     the adapter: GameRules answered by src/engine
    history.ts          one peer's copy of the game: tree of valid nodes, winning chain
  sim/                  in-memory N-peer simulator and the net.md safety properties
  room/                 room link, room code, per-room keys, membership proof (net.md, "The first online build")
  wire/                 messages between two peers and the guard that checks them on arrival
  game/                 the room log: join and again events, the games and their History; Start and Play again
  peers/                the peer set: first message, sync, forwarding, introductions; testnet.ts is its in-memory network
src/handshake-test/     the test page; browser-only code lives here
  main.ts               screens and the request / reply flows
  results.ts            result record, summary text, history
  dom.ts, format.ts, device.ts, settings.ts   small helpers
src/local/              the local game, pure: engine behind the UI contract (rules, game, save, source with bots and hand-over)
src/ui/                 the game UI (React + Tailwind)
  contract.ts           GameSnapshot, GameSource, Rules: everything the UI needs from engine/net. Start here
  model/                pure, tested: tile decoding, the in-turn arrangement reducer, labels, layout, derive, scroll edges
  mock/                 fake GameSource, stand-in Rules, demo scenarios. Replace with the engine + log later
  store.ts              Zustand store: snapshot + arrangement + actions
  components/           presentational: plain props, no game logic, no store access
  screens/              GameScreen (maps store → props), ResultScreen, join/ (joining screens), lobby/ (Home, Lobby), local/ (setup, hand-over)
  theme.css             design tokens; the one file to restyle colours and tile shape
src/kit/                the kit page: every component in every state, fake data
src/app/                play.html entry and hash routes; LocalPlay.tsx joins src/local to storage, timers and randomness; Demo*.tsx serve the mock routes
  online/               the browser shell for real rooms: identity (master secret, name), rtc.ts and dialer.ts (WebRTC), handoff.ts (links between tabs), shell.ts (the room tab), room-data.ts and idb.ts (the room log and IndexedDB), source.ts (the network GameSource, pure), OnlineHome/OnlineRoom
e2e/                    Playwright tests for acceptance criteria that need a browser; rooms.ts has the helpers for real rooms
tools/trace/            `pnpm trace`: acceptance-criteria IDs in docs/ vs tests
docs/                   design docs, spec-template.md, mockup
.claude/                agents, the /feature skill, and the format and verify hooks
.github/workflows/      CI: `pnpm check`, then deploy dist/ to GitHub Pages from main; a spec-link check on PRs
```

The workflow (spec, then tests, then code) is in `docs/workflow.md`. Screen behaviour that needs a browser gets a Playwright test in `e2e/`.

## Rules

- **Pure core, thin shell.** Game rules, the log and codecs go in `src/engine` or `src/net` and must not touch the DOM, `window`, `localStorage` or WebRTC, so they run in Node and can be tested deterministically. Browser APIs stay in the page or UI layer.
- **The engine imports nothing from net or ui.** Changing rules or the state format changes `stateHash`: bump `ENGINE_VERSION` in `src/engine/hash.ts` and update the fixed vectors.
- **UI components take plain props.** Logic goes in `src/ui/model` (pure, tested); components only render. New component or state? Add it to the kit page too.
- **Every pure module has a `*.test.ts` beside it.** Tests must be fast and deterministic: no network, no real clocks or randomness (inject them).
- **Strict TypeScript.** No `any` in `src/engine` or `src/net`. Validate anything that comes from another peer or a link before using it. `tsconfig.json` adds `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` to `strict`, and Biome rejects floating or misused promises (`void` marks fire-and-forget on purpose).
- **Small modules,** one job each. Prefer a new file over growing one past ~300 lines.
- **Follow the docs.** If code needs to differ from `docs/`, change the doc in the same commit and say why in the message.
- **Dependencies:** check the current version on npm before adding one, pin exact versions, and prefer browser built-ins (WebCrypto, CompressionStream, BroadcastChannel).
- **Style:** Biome decides (2 spaces, single quotes, no semicolons, 120 columns). Run `pnpm fix`.

## Workflow

Spec first, then tests, then code, in one PR: see `docs/workflow.md` for the stages, acceptance criteria IDs (`AC-ENG-7`), gates and gate log. `pnpm trace` checks that criteria and tests agree. In Claude Code, `/feature <change>` runs the stages with the agents in `.claude/agents/` (spec-writer, test-writer, implementer, spec-reviewer); hooks in `.claude/settings.json` format edits and run `pnpm verify` (`pnpm check` without the build) before a turn ends.

## Gotchas

- **No `pnpm` on PATH?** Use `corepack pnpm …` (the version is pinned in `package.json`), or `corepack enable` once (it may need sudo when Node lives in `/usr/bin`). The Stop hook falls back to corepack by itself.
- **The Stop hook runs `pnpm verify`** when anything under `src/`, `tools/`, `docs/` or the root config files changed. Edits to root Markdown (`AGENTS.md`, `TODO.md`, `DECISIONS.md`, `README.md`) don't trigger it.
- **Lint enforces the boundaries** (`overrides` in `biome.json`): `src/engine` can't import net, ui, local, app or React; `src/net` can't import ui, local, app, the handshake page or React; and `any` is an error in both. It is allowed elsewhere.
- **`exactOptionalPropertyTypes`:** a prop that's passed straight through (`disabled={disabled}`) must be declared `disabled?: boolean | undefined`. For a library's own types, pass a value (`disabled ?? false`).
- **CI's Node version comes from `.node-version`.** Dependabot opens weekly update PRs (`.github/dependabot.yml`).
- **`fc.assert` is async since fast-check 5:** `await` it inside an `async` test, or a failing property won't fail its test. Biome's `noFloatingPromises` flags a missing `await`.
- **In `e2e/`, wait 100 ms after a drop before clicking.** dnd-kit ignores clicks for 50 ms after a drop (gate log, `docs/workflow.md`).
- **`pnpm trace` skips `docs/spec-template.md`** (AC-WF-6): its `AC-XYZ` examples aren't criteria. Don't copy them.

## Testing the handshake page on real devices

`pnpm check` can't test WebRTC across networks. That needs real phones; see the README. A headless two-tab check on one machine is useful as a smoke test but proves nothing about NAT traversal.
