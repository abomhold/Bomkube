# To do

What's still open, roughly in order. The build order comes from `docs/handoff.md` ("Next steps") and `docs/net.md` ("Build order"). Decisions that block an item are in `DECISIONS.md`, "Open". Tick or remove an item in the commit that finishes it.

Reviewed 2026-12-26. PRs #8 to #11 are merged (the move log on the real engine, the play-again spec, lint boundaries, decisions written into the docs). `pnpm check` passes.

## Now

- [x] **Review and merge PR #8**, "Run the move log on the real engine, and give every tested rule an ID". CI is green and it merges cleanly. It deletes `toy-rules.ts`, adds `src/net/log/engine-rules.ts`, adds AC-ENG-1 to 27, AC-NET-1 to 30 and renumbers AC-UI-17 to 44. Its open question is now answered (`DECISIONS.md`, O-10).
- [x] After it merges, refresh the status line at the top of this file.

## Carry the 2026-12-26 decisions into the specs

The owner settled O-1 to O-11 (`DECISIONS.md`). The docs still list them as open. Doc wording first; the parts that change behaviour need a spec with criteria (`docs/workflow.md`).

- [x] `docs/net.md` and `docs/handoff.md`, "Open decisions": option B first, secrecy level 1, live 2-minute default, seed in `genesis` for now, no account-based carrier (FaaS later as a backup).
- [x] `docs/engine.md`: "last one standing" scores all zeros is now the rule, not an open question.
- [x] `docs/demo.md`: bots get a bit stronger; once online play works, the local game keeps bots and drops pass-and-play.
- [x] `docs/handoff.md`, "For the UI designer": he uses his own free Claude account.
- [x] `docs/net.md` "Votes": the protocol keeps the majority vote; the client offers skip only after the turn time runs out, and drop and rekey only for an away player (O-6). How long "away" is stays open (O-13).
- [x] After PR #8 merges: note the owner's O-6 choice under `docs/net.md` "Simulator findings" 5 (left out here because PR #8 adds finding 6 right below it).
- [ ] `docs/net.md` "Rejoining": spec rejoining as yourself after a full drop-out from a user ID and the game link (O-12).
- [x] `docs/net.md` "Simulator findings" 6 (after PR #8): in timed games a disconnected winner who was skipped just ran out of time; only untimed games need an "unconfirmed win" state (O-14).

## Next: play between devices (handoff step 4)

Spec: `docs/net.md`, "The first online build" (AC-NET-37 to 51, AC-UI-49 to 55), approved 2026-12-26; built. Build it in this order, each with its tests: wire messages and room identity, then the peer set on the simulator's network, then the browser shell, then the network `GameSource` and the lobby.

- [x] Room identity and wire messages: `src/net/room`, `src/net/wire` (AC-NET-37, AC-NET-39).
- [x] The peer set on the simulator's network: hello and the membership proof, sync in batches, forwarding, introductions (AC-NET-38, 40 to 44, 48).
- [x] The browser shell in `src/app/online` (WebRTC, tab delivery, Web Locks, master secret, your name in the request link), taking over the handshake page's connection code (AC-NET-50, AC-UI-50 to 54). IndexedDB moved to the next item, since there is nothing to store before the room log.
- [x] The room log (`join` events), IndexedDB storage, the network `GameSource`, the lobby and start (AC-NET-45 to 47, 49, 51; AC-UI-49, 55). The mocks behind `#home`, `#lobby`, `#join/*` and `#game/*` stay as the kit's demos.
- [ ] **Phone tests of a real room** (owner): two phones on different networks, `play.html#online`, a game to the end. The browser tests only prove it on one machine.

- [ ] **Play again without links** (`docs/net.md` and `docs/ui.md`, "Playing again"; AC-NET-31 to 36, AC-UI-45 to 48, planned). Spec approved 2026-12-26. Build it with the room and start-up code: keep connections open after a result, `again` taps, `genesis` with `after`, the lower-ID rule, and the result screen's "Play again" and "Start with N".

## After that (net.md build order 5 and 6)

- [ ] Votes in the UI: skip, drop, rekey, with the turn timer and the `G` cap (`net.md`, "Timers and slow links"). Offer drop and rekey only for away players (O-6).
- [ ] Easy rejoin after a full drop-out, from a user ID and the game link (O-12, once specced).
- [ ] Commit-and-reveal of the shuffle seed (O-4, after live play works).
- [ ] Presence (ephemeral, display only) and the network states table in `docs/ui.md`.
- [ ] Play at different times: slow-link and by-mail modes, move links, notifications.
- [ ] Chat between devices (`chat` events).
- [ ] Later, if by-mail play needs it: a FaaS backup carrier (O-5). Relays, an introducer and secrecy levels 2 and 3 are not planned (O-1, O-2).

## Check on real devices (owner)

These can't be tested in CI; see the README.

- [ ] **Risk 2:** how long a handshake half stays usable, two phones and a laptop on different networks, delays of 10 s to 5 min.
- [ ] **Risk 3:** links opened in chat apps' built-in browsers (WhatsApp, Messenger, Instagram, Discord), and whether Paste covers them.
- [ ] Record the results in `docs/handoff.md` ("Not yet verified"), since they shape the joining flow.

## Docs out of date

- [x] `README.md` still says the repo holds only step 1 (the handshake page); the engine, log, simulator, UI and local game are built.
- [x] `docs/handoff.md` still says "No game code has been written yet", and its table describes `README.md` as "This file".
- [x] `docs/stack.md`, "Repository layout", says the boundaries are "enforced by a lint rule": true now.
- [x] `docs/stack.md` lists `@dnd-kit/sortable`, `idb` and `qrcode`/`qr-scanner`, none of which is installed. Fine as plans, but mark them "not added yet" as shadcn/ui is.

## Tooling and code health

- [x] **Enforce the import boundaries** with Biome `noRestrictedImports` overrides.
- [x] **Turn `noExplicitAny` back on** for `src/engine` and `src/net`.
- [x] **Pin `@types/node`** at 26.6.11.
- [x] **Split `src/net/codec.ts`** (475 lines) into `codec.ts` (binary layout, encode/decode, 226) and `sdp.ts` (SDP fields, 257), each with its tests.
- [ ] **`src/handshake-test/main.ts`** (490): its WebRTC helpers moved to `src/app/online/rtc.ts`; the rest stays as it is while the page is the tool for phone tests (net.md, "Where the code lives"). Split it only if it needs to change.
- Left as is: `src/net/log/history.ts` (336) is one class whose parts all work on the same private maps; splitting it would make it harder to follow, not easier.
- [x] **`pnpm trace` skips `docs/spec-template.md`** (AC-WF-6).
- [x] The Stop hook falls back to `corepack pnpm` when `pnpm` isn't on PATH.
- [x] Stricter checks: `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` and friends in `tsconfig.json`; Biome's promise and import-cycle rules; Dependabot; Node pinned in `.node-version`; Pages permissions only on the deploy job.
- [ ] Optional, later: knip for unused exports (needs `src/engine/index.ts` marked as an entry point), actionlint for the workflows, and a link checker for `docs/`.

## Game and UI, later

- [ ] A bit stronger bots: simple table rearranging, since today they never rearrange (O-7). Needs a spec in `docs/demo.md`.
- [ ] Once online play works, drop pass-and-play from the local game and keep practice against bots (O-8).
- [ ] A colour-blind palette toggle (`docs/ui.md`, "Later"). The per-colour markers under numerals are already built (`ColourMarker.tsx`).
- [ ] Emotes and reactions over chat (`docs/ui.md`, "Later").
- [ ] Update the mockup with the network states, vote banner, history tab and joining screens (`docs/handoff.md`, "Known gaps in the mockup").
- [ ] Add shadcn/ui when the first real dialog or menu is needed (`docs/stack.md`).
- [ ] Replay of a finished game (`docs/ui.md`, "History and replay"): the result screen has a Replay button, but nothing plays a game back yet, and the local game leaves it out (`docs/demo.md`).
