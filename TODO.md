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

Spec: `docs/net.md`, "The first online build" (AC-NET-37 to 49, AC-UI-49 to 51, planned), approved 2026-12-26. Build it in this order, each with its tests: wire messages and room identity, then the peer set on the simulator's network, then the browser shell, then the network `GameSource` and the lobby.

The UI already runs from a `GameSource` (`src/ui/contract.ts`); today only `src/local` and `src/ui/mock` supply one. Each item below needs a spec in `docs/net.md` with criterion IDs first (`docs/workflow.md`).

- [ ] **Transport, option B.** Turn the handshake test page's code (`src/handshake-test/rtc.ts`, `src/net/codec.ts`) into a reusable connection layer: request link, reply link, Paste fallback, data channel. Browser code stays outside `src/net`.
- [ ] **Sync over a data channel.** Exchange log events between peers, hold events for missing parents (already in `history.ts`), and re-send what the other side lacks.
- [ ] **Rooms and identity** (`net.md`, "Rooms and identity"): room secret in the fragment, a master secret per browser and a key pair per room, the four-character room code, Web Locks for one writer per identity.
- [ ] **Starting a game** (`net.md`, "Starting a game"): `join`, `genesis`, seats, with the seed in `genesis` (O-4: commit-and-reveal comes later).
- [ ] **Storage:** keep the log in IndexedDB (`idb`), write a move before sending it, and re-send it after a reload instead of making a new one.
- [ ] **A network `GameSource`** that joins the log, the transport and the store, replacing the mocks behind `#home`, `#lobby`, `#join/*` and `#game/*`.
- [ ] **Live play** end to end, with a Playwright test of several tabs playing one game.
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
- [ ] **`src/handshake-test/main.ts`** (490): split it while building the transport layer, which reuses its flows. Its screens share one mutable session and call each other, so splitting it alone would mean rewiring untested browser code twice.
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
