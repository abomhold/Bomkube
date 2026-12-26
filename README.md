# Bomkube (Rumikube)

A browser-based, Rummikub-style tile game for 2–10 friends, with no server to run. The design is in [`docs/`](docs/handoff.md).

What's built so far: the game engine, the signed move log with a 10-player simulator, the game UI with a playable local game, and a test page for the no-relay handshake (option B in [`docs/net.md`](docs/net.md)). Playing between devices isn't wired in yet. What's left is in [`TODO.md`](TODO.md), and the decisions so far are in [`DECISIONS.md`](DECISIONS.md).

The handshake test page answers two open questions before online play is built on top of it:

- **Risk 2:** how long a WebRTC handshake half stays usable while a person passes the reply link through a chat app.
- **Risk 3:** whether links opened inside chat apps' built-in browsers can still get the reply to the waiting tab, and whether the Paste fallback covers them.

## The game UI (work in progress)

`play.html` is the game. It opens a **local game** on the real engine: you against bots, or several people passing one device round (`docs/demo.md`). Playing between devices is not wired in yet. Live at **https://abomhold.github.io/Bomkube/play.html** once merged.

- `play.html` (or `#play`): set up and play a local game. It is saved on the device after every move.
- `play.html#kit`: every component in every state. Made for opening on a phone.
- `play.html#game/mockup`, `#game/ten`, `#game/mail`, `#game/six`: mock scenarios with fake data (network states the local game can't show). Drag tiles, or tap a tile and then tap where it goes.
- `play.html#join/ask` (and `waiting`, `let-in`, `connected`, `joining`, `failed`, …): the joining screens.
- `play.html#home`, `#lobby` (and `#lobby/guest`), `#game/over`: home, the lobby and the result screen, with fake data.

## Using the test page

Live at **https://abomhold.github.io/Bomkube/** once Pages is on.

1. On device A, tap **Make a request link** and share it through any chat app. Keep the tab open.
2. On device B, open the link. It makes a **reply link**. Wait as long as you want to test (10 s, 1 min, 5 min…), then share it back.
3. On device A, open the reply link. It hands the reply to the waiting tab and tells you to switch back. If it can't (a chat app's built-in browser, a different browser), copy the code and use **Paste** in the waiting tab.
4. Both pages show whether the connection opened, how long each half waited, how long connecting took, the network path (host, srflx = direct through NAT, relay) and the ping. **Copy results** gives a text summary to paste into chat. Results are also kept per device under "Past results".

Things worth trying: Wi‑Fi to mobile data, two different mobile carriers, a phone hotspot, opening the reply inside WhatsApp / Messenger / Instagram / Discord, leaving the request tab in the background while you're in the chat app.

## How it's built

All TypeScript, built with Vite. The game UI uses React and Tailwind; the handshake test page below uses no framework.

| Part | Where |
|---|---|
| Link codec: packs the ~1 KB SDP offer or answer into a ~110–200 character code, and back. Pure, runs in Node, unit-tested | `src/net/codec.ts`, `src/net/sdp.ts` |
| Page: WebRTC, passing the reply between tabs (BroadcastChannel, with localStorage as a backup), timing, results | `src/handshake-test/` |

The compact code keeps only what a data channel needs: ICE username and password, the DTLS fingerprint and role, the media id and the UDP candidates. If a browser's SDP doesn't fit that shape, the page falls back to a deflated copy of the whole SDP (also selectable in Settings, for debugging).

Code layout:

```
<1 byte version+flags> <4 bytes session id> <4 bytes unix time> <compact fields | deflated SDP>   → base64url
```

## Developing

Needs Node 22 and pnpm. See [AGENTS.md](AGENTS.md) for layout and conventions.

```sh
pnpm install
pnpm dev        # http://localhost:5173 (and your LAN IP)
pnpm check      # lint, typecheck, tests, build: the same as CI
```

Pushes to `main` run `pnpm check` and deploy `dist/` to GitHub Pages (`.github/workflows/pages.yml`). In the repo's Settings → Pages, set the source to **GitHub Actions**.
