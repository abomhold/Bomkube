# Stack

Frameworks and libraries for the game. Pairs with engine.md, net.md and ui.md.

Versions are the current major releases on npm as of 2026-11-12. Everything is MIT, ISC, Apache-2.0 or public domain.

## Principles

- **Few dependencies, each doing one job.** The engine and the log are small enough to own.
- **TypeScript everywhere**, one language for engine, networking and UI.
- **A static site.** No backend, no build-time services.
- **The UI is easy to restyle.** A non-coder is designing it with Claude, so the visual layer has to be separate from game logic and written in what Claude produces most reliably: React and Tailwind.

## Decisions

### Foundation

| Job | Choice | Why |
|---|---|---|
| Language | TypeScript 7, strict mode | Shared types between engine, log and UI |
| Build and dev server | Vite 8 | Static output, fast, no config to speak of |
| Package manager | pnpm | Fast, strict about undeclared dependencies |
| Lint and format | Biome 2 | One tool instead of ESLint plus Prettier. It also checks the import boundaries and promise handling |
| Hosting | GitHub Pages, deployed by a GitHub Action | Free, static, a preview URL for every change |

### Engine (`src/engine`)

| Job | Choice | Why |
|---|---|---|
| Hashing (shuffle stream, state hash) | `@noble/hashes` | Synchronous SHA-256. The browser's built-in hashing is async, and the engine must be a pure synchronous function |
| Everything else | No dependencies | About 300 lines of rules |

### Log and networking (`src/net`)

| Job | Choice | Why |
|---|---|---|
| Events, signatures, relay connections | `nostr-tools` 2 | Event IDs, BIP-340 signing and verification, and a relay pool, all ready-made |
| Encryption of event content | WebCrypto AES-256-GCM | Built into the browser |
| Key derivation (room key, per-room identity) | HKDF from `@noble/hashes` | Already a dependency |
| Local storage of the log | `idb` 8 (IndexedDB) | Durable, async, holds thousands of events. localStorage is too small and blocks the page. Not added yet: comes with online play |
| Checking incoming messages | `zod` 4 | Everything from a relay is untrusted input and needs a schema check before the engine sees it |
| One tab writing per identity | Web Locks API | Built into the browser |

The table above is for the relay option in net.md. The no-relay option changes this layer:

| Job | Choice | Why |
|---|---|---|
| Signed messages | `nostr-tools` signing functions only, no relay pool | Same message format, so a relay can be added later without changing the log |
| Direct connections | The browser's WebRTC API, no library | The handshake is custom (packed into links), which libraries don't cover |
| Address lookup | Public STUN servers (two, from different providers) | The only outside service |
| QR codes | `qrcode` to draw, `qr-scanner` to read | In-person joining. Not added yet |
| Sending links | Web Share API, with copy as fallback | One tap back to the same chat |
| Passing a reply to the waiting tab | BroadcastChannel | Built into the browser |

Encryption of message content isn't needed without a relay: direct connections are already encrypted.

### UI (`src/ui`)

| Job | Choice | Why |
|---|---|---|
| Framework | React 19 | The best-supported target for Claude-generated UI and for drag-and-drop libraries |
| Styling | Tailwind CSS 4, with the ui.md colours as CSS variables | Designs made in a Claude chat translate almost line for line |
| Dialogs, menus, tabs, toasts | shadcn/ui (Radix underneath) | Accessible building blocks, copied into the repo so they can be restyled freely. Not added yet: the first UI pass needed only buttons and tabs, written by hand in `src/ui/components`. Add shadcn when the first dialog or menu is needed |
| Drag and drop | `@dnd-kit/core` 6 and `@dnd-kit/sortable` | Mouse, touch and keyboard. Stable, though unchanged since late 2024. Only `@dnd-kit/core` is added so far |
| App state | Zustand 5 | One small store: the state derived from the log, plus the player's uncommitted arrangement |
| Icons | `lucide-react` | Matches shadcn/ui |
| Fonts | `@fontsource-variable` packages (Manrope, Rubik) | Bundled with the site, so no third-party font requests |
| Animation | CSS transitions first; `motion` only if tiles need layout animation | Avoids a dependency until it's needed |
| Sound | The browser's Audio API | A handful of short clips |
| Routing | None: the room secret lives in the URL fragment | Three screens don't need a router |

### Testing

| Job | Choice | Why |
|---|---|---|
| Unit tests | Vitest 5 | Shares Vite's config |
| Property tests | `fast-check` 4 | Random games and random message schedules, for the convergence properties in net.md |
| Multi-player browser tests | Playwright | Several tabs playing one game |

### Later, when needed

| Job | Choice | When |
|---|---|---|
| Direct browser-to-browser fast path | `trystero` | If relay latency is a problem |
| Installable app, offline shell | `vite-plugin-pwa` | With by-mail play |
| Hidden racks (level 3) | `@noble/curves` (ristretto255) | If you build mental poker |

## Not using

| Option | Why not |
|---|---|
| boardgame.io | Built around one authoritative host. The log design has none |
| Automerge or Yjs | The log is a grow-only set of signed events. A general CRDT library adds weight and can't enforce turn order anyway |
| PeerJS | Depends on one signalling server, and WebRTC is no longer required |
| Next.js or another full framework | Nothing to render on a server |
| Redux | More ceremony than one small store needs |
| Storybook | Replaced by a kit page, below |
| `@dnd-kit/react` (the rewrite) | Still pre-1.0 (0.5). Revisit when it's stable |

## Repository layout

One package, with boundaries enforced by a lint rule:

```
src/
  engine/   pure rules; imports nothing from net or ui
  net/      log, validation, fork choice, transports; imports engine only
  ui/       React components; talks to net through one store and the interfaces in ui/contract.ts
  kit/      a page showing every component with fake data
  app/      the play.html entry and its hash routes
docs/       engine.md, net.md, ui.md, stack.md
```

- **`src/engine` and `src/net` have no DOM imports**, so they run in Node for tests and for the 10-peer simulator.
- **Components in `src/ui` take plain props** (a tile, a set, a rack, a player row) and contain no game logic.

## Working with a non-coding designer

- **He designs in a Claude chat**, from the mockup and ui.md, and hands over screens or component designs.
- **Those get translated into `src/ui` components.** Because the designs and the app both use React and Tailwind, this is mostly copying markup and wiring props.
- **The kit page** (`play.html#kit`; the site root is still the handshake test page) shows every component in every state from the ui.md table: selected tile, invalid set, skipped banner, 10-player list. Each change gets a preview URL he can open on his phone, with no setup on his side.
- **Design tokens live in one CSS file.** Changing the felt colour or the tile shape is a one-line edit that he can ask for in plain words.
