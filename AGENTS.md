# Agent guide

Instructions for AI coding agents (and humans) working in this repo. Keep this file short and current: if you change a command, a folder or a rule below, update it in the same commit.

## What this is

A browser-only, Rummikub-style tile game for 2–10 players, with no server. Everything is TypeScript. The design lives in `docs/` and is the source of truth for behaviour:

- `docs/handoff.md`: status, decisions, open questions, build order. **Read first.**
- `docs/engine.md`: rules, tile sets, deterministic state, scoring.
- `docs/net.md`: signed move log, fork choice, votes, transports (option B, no relay, is the working assumption).
- `docs/ui.md`: screens, layout, joining flow, visual tokens.
- `docs/stack.md`: libraries and why.
- `docs/workflow.md`: how a change goes from spec to PR, and the gates.

Current state: steps 1 (handshake test page), 2 (engine, `src/engine`) and 3 (signed move log and simulator, still against a toy stand-in for the engine).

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
```

## Layout

```
index.html              page shell (the handshake test page for now)
src/engine/             pure game rules: no DOM, runs in Node; public API in index.ts, code map in docs/engine.md
src/net/                pure logic: no DOM, no browser-only APIs, runs in Node
  codec.ts              packs a WebRTC SDP offer/answer into a short link code
  log/                  signed move log: events, validation, votes, fork choice
    rules.ts            GameRules: the seam the engine plugs into
    toy-rules.ts        stand-in game until src/engine exists
    history.ts          one peer's copy of the game: tree of valid nodes, winning chain
  sim/                  in-memory N-peer simulator and the net.md safety properties
src/handshake-test/     the test page; browser-only code lives here
  main.ts               screens and the request / reply flows
  rtc.ts                thin RTCPeerConnection helpers
  results.ts            result record, summary text, history
  dom.ts, format.ts, device.ts, settings.ts   small helpers
docs/                   design docs and mockup
.github/workflows/      CI: `pnpm check`, then deploy dist/ to GitHub Pages from main
```

Planned (from `docs/stack.md`): `src/net/` (log, validation, fork choice, transports; imports engine only), `src/ui/` (React components with plain props, no game logic).

## Rules

- **Pure core, thin shell.** Game rules, the log and codecs go in `src/engine` or `src/net` and must not touch the DOM, `window`, `localStorage` or WebRTC, so they run in Node and can be tested deterministically. Browser APIs stay in the page or UI layer.
- **The engine imports nothing from net or ui.** Changing rules or the state format changes `stateHash`: bump `ENGINE_VERSION` in `src/engine/hash.ts` and update the fixed vectors.
- **Every pure module has a `*.test.ts` beside it.** Tests must be fast and deterministic: no network, no real clocks or randomness (inject them).
- **Strict TypeScript.** No `any` in `src/engine` or `src/net`. Validate anything that comes from another peer or a link before using it.
- **Small modules,** one job each. Prefer a new file over growing one past ~300 lines.
- **Follow the docs.** If code needs to differ from `docs/`, change the doc in the same commit and say why in the message.
- **Dependencies:** check the current version on npm before adding one, pin exact versions, and prefer browser built-ins (WebCrypto, CompressionStream, BroadcastChannel).
- **Style:** Biome decides (2 spaces, single quotes, no semicolons, 120 columns). Run `pnpm fix`.

## Workflow

Spec first, then tests, then code, in one PR: see `docs/workflow.md` for the stages, acceptance criteria IDs (`AC-ENG-7`), gates and gate log. `pnpm trace` checks that criteria and tests agree. In Claude Code, `/feature <change>` runs the stages with the agents in `.claude/agents/` (spec-writer, test-writer, implementer, spec-reviewer); hooks in `.claude/settings.json` format edits and run `pnpm verify` (`pnpm check` without the build) before a turn ends.

## Testing the handshake page on real devices

`pnpm check` can't test WebRTC across networks. That needs real phones; see the README. A headless two-tab check on one machine is useful as a smoke test but proves nothing about NAT traversal.
