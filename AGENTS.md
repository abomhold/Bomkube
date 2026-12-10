# Agent guide

Instructions for AI coding agents (and humans) working in this repo. Keep this file short and current: if you change a command, a folder or a rule below, update it in the same commit.

## What this is

A browser-only, Rummikub-style tile game for 2–10 players, with no server. Everything is TypeScript. The design lives in `docs/` and is the source of truth for behaviour:

- `docs/handoff.md`: status, decisions, open questions, build order. **Read first.**
- `docs/engine.md`: rules, tile sets, deterministic state, scoring.
- `docs/net.md`: signed move log, fork choice, votes, transports (option B, no relay, is the working assumption).
- `docs/ui.md`: screens, layout, joining flow, visual tokens.
- `docs/stack.md`: libraries and why.

Current state: step 1 (WebRTC handshake test page, `index.html`) and the UI from step 5 (`play.html`), driven by mock data. No engine or log yet: the UI talks to them through `src/ui/contract.ts`, which a mock implements today.

## Commands

```sh
pnpm install
pnpm check        # lint + typecheck + tests + build. Run before every commit; CI runs the same.
pnpm test         # Vitest, ~1 s, Node environment
pnpm test:watch
pnpm typecheck
pnpm fix          # Biome: format and auto-fix lint
pnpm dev          # http://localhost:5173 and your LAN IP (for testing on a phone)
pnpm e2e          # Playwright browser tests in e2e/ (builds first). CI runs these after pnpm check
```

## Layout

```
index.html              the handshake test page
play.html               the game UI: #game/<scenario> demos, #home, #lobby, #join/<screen>, #kit (the designer's kit page)
src/net/                pure logic: no DOM, no browser-only APIs, runs in Node
  codec.ts              packs a WebRTC SDP offer/answer into a short link code
  codec.test.ts
src/handshake-test/     the test page; browser-only code lives here
  main.ts               screens and the request / reply flows
  rtc.ts                thin RTCPeerConnection helpers
  results.ts            result record, summary text, history
  dom.ts, format.ts, device.ts, settings.ts   small helpers
src/ui/                 the game UI (React + Tailwind)
  contract.ts           GameSnapshot, GameSource, Rules: everything the UI needs from engine/net. Start here
  model/                pure, tested: tile decoding, the in-turn arrangement reducer, labels, layout, derive
  mock/                 fake GameSource, stand-in Rules, demo scenarios. Replace with the engine + log later
  store.ts              Zustand store: snapshot + arrangement + actions
  components/           presentational: plain props, no game logic, no store access
  screens/              GameScreen (maps store → props), ResultScreen, join/ (joining screens), lobby/ (Home, Lobby)
  theme.css             design tokens; the one file to restyle colours and tile shape
src/kit/                the kit page: every component in every state, fake data
src/app/                play.html entry and hash routes
e2e/                    Playwright tests for acceptance criteria that need a browser
docs/                   design docs and mockup
.github/workflows/      CI: `pnpm check`, then deploy dist/ to GitHub Pages from main
```

Planned (from `docs/stack.md`): `src/engine/` (pure rules, imports nothing from net or ui), `src/net/` (log, validation, fork choice, transports; imports engine only). To plug them into the UI, implement `GameSource` and `Rules` from `src/ui/contract.ts` and swap them in for `createMockSource` / `mockRules` in `src/app/DemoGame.tsx`.

## Workflow: spec → tests → code

This project is spec-driven. For every new feature or behaviour change:

1. **Spec first.** Write or update the requirement in the right doc under `docs/` (ui.md, engine.md, net.md): what it does, why, and numbered **acceptance criteria** that can each be checked. Note what is out of scope.
2. **Tests from the spec.** Write tests for each criterion before the code, and say in the doc where they live. Pure logic gets Vitest tests beside the module; screen behaviour that needs a browser gets a Playwright test in `e2e/`. Run them and see them fail.
3. **Code** until the tests pass. If the code has to differ from the spec, change the spec in the same PR and say why.
4. **Commits in that order** where practical (spec, tests, code), so a reviewer can read the spec and tests on their own.

Bug fixes: add a failing test that reproduces the bug first; update the spec if the bug was a gap in it.

## Rules

- **Pure core, thin shell.** Game rules, the log and codecs go in `src/engine` or `src/net` and must not touch the DOM, `window`, `localStorage` or WebRTC, so they run in Node and can be tested deterministically. Browser APIs stay in the page or UI layer.
- **UI components take plain props.** Logic goes in `src/ui/model` (pure, tested); components only render. New component or state? Add it to the kit page too.
- **Every pure module has a `*.test.ts` beside it.** Tests must be fast and deterministic: no network, no real clocks or randomness (inject them).
- **Strict TypeScript.** No `any` in `src/engine` or `src/net`. Validate anything that comes from another peer or a link before using it.
- **Small modules,** one job each. Prefer a new file over growing one past ~300 lines.
- **Follow the docs.** If code needs to differ from `docs/`, change the doc in the same commit and say why in the message.
- **Dependencies:** check the current version on npm before adding one, pin exact versions, and prefer browser built-ins (WebCrypto, CompressionStream, BroadcastChannel).
- **Style:** Biome decides (2 spaces, single quotes, no semicolons, 120 columns). Run `pnpm fix`.

## Testing the handshake page on real devices

`pnpm check` can't test WebRTC across networks. That needs real phones; see the README. A headless two-tab check on one machine is useful as a smoke test but proves nothing about NAT traversal.
