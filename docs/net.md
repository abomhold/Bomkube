# Networking

How 2–10 browsers share one game with no server of ours, over links that may be slow or intermittent. Pairs with engine.md (the rules) and ui.md.

This replaces the earlier host-and-election design. The game is now a signed, append-only move log that every peer validates. There is no host.

## Requirements

**Must**

1. **No infrastructure of ours.** Free public services are fine. The site is static hosting.
2. **Works across any networks**, with nobody changing router settings.
3. **Join by link.** No accounts, no installs.
4. **2–10 players.**
5. **One game state.** All peers converge on the same history, whatever order messages arrive in.
6. **No single point of failure.** Any player can refresh, drop or leave for good, and the game goes on.
7. **Latency-tolerant.** Correct and fair at round trips of seconds. Usable when players are online at different times (turn-by-mail).

**Should**

8. Moves appear within about a second when everyone is online on normal links.
9. Private rooms: outsiders can't read or join.
10. Chat. Spectators.

**Not required**

- Strong anti-cheat or hidden racks by default. See "Secrecy" for the upgrade path.
- Matchmaking with strangers, accounts, cross-game stats.

## The design in one paragraph

Every move is a small signed message that points at the move before it. The set of all such messages is the game; the board is whatever the engine computes by replaying them. Peers pass messages over a transport (public relays in option A, direct browser-to-browser connections in option B), and every peer keeps its own copy. Because each message is signed and independently checkable, it doesn't matter how a message reaches you: a relay, another peer, or a file. Agreement between players is needed for one thing only: deciding that someone has taken too long.

## Why this shape

CRDTs give convergence without coordination, but only for information that grows (the CALM theorem). Most of this game is like that:

| Need | Only grows? | Coordination-free? |
|---|---|---|
| Chat | Yes | Yes |
| Appending the next move | Yes | Yes |
| "This move is legal" | A deterministic check of the history | Yes, every peer checks |
| Draws | Yes, the pool order is fixed at the start | Yes |
| "X did *not* move in time" | **No** | **Needs a vote** |

Turn order does the rest: only one player may sign the move for a given turn, so concurrent writes are rare by construction.

## Transport options

The move log doesn't care how messages travel. There are two ways to carry them, and they can be combined. Everything outside this section (the log, votes, fork choice, timers, secrecy) is the same for both.

| | Option A: public relays | Option B: no relay |
|---|---|---|
| Outside services | Public Nostr relays | Address lookup (STUN) only |
| Joining | Open a link | Two links passed by hand, once per session |
| Works on every network | Yes | No: a player who can't reach anyone directly can't join |
| Nobody else online when you play | The relay holds your move | The move waits, or you send it as a link |
| Rejoining after a refresh | Automatic | A new handshake |
| Third parties carrying game data | Relays, encrypted | None |
| Untested assumption | Relays accept and keep our messages | How long a handshake stays usable |

### Option A: public relays

Public Nostr relays carry everything. WebRTC isn't required.

| | Relays only (proposed) | WebRTC mesh (earlier plan) |
|---|---|---|
| Gets through strict networks | Yes: an outgoing WebSocket on port 443 | Needs a TURN relay for some pairs; up to 45 pairs at 10 players |
| Players online at different times | Yes, relays store messages | No |
| Latency | Roughly 100–500 ms | Lowest |
| Third parties carrying data | Relays (encrypted) | TURN for some pairs (encrypted) |
| Code | A WebSocket client | Signalling, ICE, TURN config, reconnection |

- The relays are the same public infrastructure Trystero would have used just to introduce peers. Using them for the data too removes the whole NAT problem.
- **WebRTC stays available as an optional fast path** (Trystero, same room secret, same messages, de-duplicated by ID). It adds speed and a second route, and nothing depends on it.
- **Any carrier works.** Messages are self-authenticating, so a "sync bundle" file or QR code is a valid transport for truly disconnected play.

#### Relay variants

"Relay" covers several different jobs. From least involvement to most:

| Variant | What the third party does | Sees game data | Every network | Mailbox | Join by opening a link |
|---|---|---|---|---|---|
| A1. Introducer only | Carries the ~1 KB handshake, then steps away. Play is direct | No | No | No | Yes |
| A2. Introducer plus fallback relay (TURN) | As A1, and forwards encrypted traffic for pairs that can't connect directly | No (encrypted, not stored) | Yes | No | Yes |
| A3. Store-and-forward relays (Nostr) | Stores and delivers every message | Encrypted only | Yes | Yes | Yes |
| A4. Hosted database (Firebase, Supabase) | As A3, from one company, with an account and a project to set up | Encrypted only | Yes | Yes | Yes |
| A5. Your own relay | As A3, on a machine you run | It's yours | Yes | Yes | Yes |

- A1 is option B with the hand-passing automated.
- A3 is what the rest of this section describes.
- A5 is the only variant with no outside party, and it breaks "no infrastructure of ours".

#### Public services that could fill the A3 role

All are free, need no signup and are reachable from a browser. None makes guarantees, so each needs the same half-day test before the game relies on it.

| Service | What it is | How long it holds messages | Strength | Weakness |
|---|---|---|---|---|
| Nostr relays | Many independent public servers for signed messages | Varies by relay; often long | Many relays, so no single point of failure | Each relay sets its own rules |
| ntfy.sh | A public "post to a topic, subscribe to a topic" service | 12 hours is the server default; the public server's setting isn't documented | Can also send phone notifications for "it's your turn" | One service; short retention; modest rate limits |
| Public MQTT brokers (HiveMQ, EMQX, Mosquitto) | Message brokers with free public test servers | Only the latest message per topic | Simple, fast, several providers | Meant for testing; storage needs one topic per move |
| Waku | A decentralised messaging network with a browser library | Not stated in its docs | Similar in spirit to Nostr | Less widely used; reliability unconfirmed |
| GUN | A browser-first shared database with public relay peers | Unclear | Made for browser-to-browser apps | Reliability of public peers unverified |

- Short retention matters less than it looks: every browser keeps the full log and re-posts what a service is missing. The service only has to hold a move until one other player picks it up.
- Two services can be used at once, since moves are signed and the carrier is swappable.

#### Possible later

Set aside for now; both need an account, which the options above don't.

- **A serverless function we deploy** (for example Cloudflare Workers with its free storage). No machine to maintain. Sits between A4 and A5.
- **IPFS with a pinning service.** Keeping data available needs a pinning account, so it behaves like A4.

Behind an interface:

```ts
interface Transport {
  publish(event: SignedEvent): Promise<void>
  subscribe(room: RoomTag, onEvent: (e: SignedEvent) => void): Unsubscribe
  fetchAll(room: RoomTag): Promise<SignedEvent[]>
}
// Implementations: NostrRelays (option A), DirectMesh and MoveLinks (option B), InMemory (tests)
```

### Option B: no relay

Browsers connect directly, and the players pass the connection handshake to each other through a chat app they already use. The only outside service is a public address-lookup server (STUN), which tells a browser its own public address and sees nothing else.

#### The handshake

For two browsers to connect, each must give the other about 1 KB of connection details: its addresses, a security fingerprint and a one-time password. Packed into binary and written as a link, each half is about 200 characters, short enough for a tidy link or an easy QR code. Each half works once.

**In a group chat (joiner starts):**

1. One permanent room link sits in the chat.
2. A joiner opens it. Their browser makes a **join request** link, which they post back.
3. Anyone already in the game taps it. Their browser makes a **welcome** link, which they post.
4. The joiner taps that, and they're in.

Nobody is the host. If two people answer the same request, the joiner uses the first and ignores the second.

**One to one, or in person (inviter starts):** the inviter shows an invite as a link or QR; the friend opens it and shows a reply link or QR; the inviter opens that. In person it's two camera scans.

Both flows use one code format, and the rule for players is the same everywhere: open the link you were sent, and the app says what to send back.

**Getting the reply to the right tab.** Tapping a link opens a new tab, but the half-open connection lives in the tab that made the request. The new tab passes the reply to the waiting tab (BroadcastChannel), confirms, and asks the player to switch back. Fallbacks:

- a Paste button in the game tab;
- a camera scan;
- a prompt to open the link in the real browser, for chat apps that use their own built-in one.

#### After the first connection

- **Introductions are automatic.** Once a newcomer is connected to one member, that member's browser carries the handshakes between the newcomer and everyone else. Ten players need 9 manual exchanges in total, not 45.
- **Every pair tries to connect directly.** The browser with the lower public key makes the offer, so the two never both start at once.
- **Players forward for each other.** On connecting, two peers compare what they hold and send what the other lacks. New messages go to every connected peer, de-duplicated by ID. A pair that can't connect directly still gets each other's moves through anyone both can reach. Moves are signed, so a go-between can't change them.

#### Rejoining

Refreshing or closing the tab drops every connection. Coming back is the same request and welcome exchange with anyone who's online, followed by a sync of the log from them. One surviving copy of the log is enough to restore the game for everyone.

The page warns before closing during a live game.

#### Playing again

**Requirement.** A group that has just finished a game can start the next one without passing any links. Asked for by the owner on 2026-12-26.

**Why it works.** A room outlives its games. The room secret, each player's per-room key (their seat) and the open connections all stay the same from one game to the next; only the game ID changes. A new game is just another `genesis`, and it travels over the connections already open, like any move.

**Rules.**

- When a game ends, the connections stay open. The result screen keeps the room, so nobody has to reconnect.
- Any seat of the finished game can tap Play again. That posts `again {after}`, where `after` is the finished game's ID. Taps only accumulate, like votes.
- The next game starts when every seat of the finished game has tapped, or when a seat that has tapped chooses to start with the seats that have tapped so far (at least 2). Starting posts a `genesis` with `after` set, the same rules, those seats with the same keys, and a new seed (in `genesis` for now; commit-and-reveal later, see "Starting a game").
- If two seats start at once, there are two geneses with the same `after`. The one with the lower event ID is the game, on every peer; the other is ignored. The window is the time it takes a genesis to reach everyone, so moves on the ignored one are rare and are dropped.
- A seat that is in the new game but disconnected keeps its seat: it has the same key, so when it rejoins (above) it syncs and plays. Until then the turn timer and votes treat it like any absent player.
- A seat left out of the new game can watch it; it joins the one after through the lobby.
- Changing the rules or seats goes through the lobby instead, which also keeps the room and its connections.
- Playing at different times: Play again can also write the new `genesis` into a move link, so a group playing by mail starts the next game with one link in the chat, without a handshake.

**How it is built** (owner's go-ahead, 2026-12-26):

- **`again`** is `{t: "again", v: 1, after}` in the signed event format, kept in the room log. A tap counts once the game `after` is finished and only if its signer holds a seat there (at the finished game's winning tip).
- **`genesis` gets an optional `after`**, the finished game's ID. Such a genesis is accepted when `after` is a finished game in the room, its signer and every seat it lists hold a seat there and have tapped, and it seats at least 2. Until those taps or the end of `after` arrive, it waits in the room log rather than being rejected, since events can arrive in any order. A genesis that lists a key without a seat in `after`, or is signed by one, is rejected.
- **The next game has the same rules:** the finished game's config, which always fits fewer seats. Seats keep the finished game's order, minus anyone left out.
- **Starting by itself:** when every seat is in, the seat whose key is lowest among itself and the seats it is connected to posts the genesis. Each group of connected peers has one such seat; two starts in different groups are settled by the lower-ID rule above.
- **The room's game:** the latest `genesis` without `after` signed by the creator (Start in the lobby) begins the room's run of games; from it, each game's next is the accepted `genesis` with that `after` and the lowest ID. The newest game in that run is the one the room shows. Start in the lobby is offered only when there is no game or the room's game is finished, and seats everyone who joined.
- **Left out:** a player who held a seat in the finished game but not in the next one watches it, with the notice "The next game started without you".
- **Browser tests** set `bomkube:test-config` in `localStorage` to a tiny deck, which the creator's lobby merges into the config it starts with, so a game ends in a few turns.
- AC-NET-36 waits for move links.

**What it can't do.** Under option B a closed tab has no connections left, and only a handshake can make new ones. A player who closed the tab between games rejoins with the usual request and welcome (two links, with anyone online). Removing that step needs an introducer ("Adding an introducer later").

**Acceptance criteria.** Node tests on the room log and the peer set's in-memory network (`src/net/game`), and the source (`src/app/online/source.test.ts`); browser tests in `e2e/` (ui.md, "Playing again").

- **AC-NET-31** (planned) A `genesis` with `after` set is accepted only when `after` is a finished game in the same room and every seat it lists was a seat of that game.
- **AC-NET-32** (planned) A peer that holds two valid geneses with the same `after` follows the one with the lower event ID, and every peer with the same events follows the same one.
- **AC-NET-33** (planned) A new game starts on every seat's device from messages sent over the connections that were already open: no new handshake is made, and no link is needed.
- **AC-NET-34** (planned) `again` taps from different peers combine: once every seat of the finished game has tapped, any of them may post the genesis; before that, only a seat that has tapped may start, with at least 2 tapped seats.
- **AC-NET-35** (planned) A seat in the new game that rejoins after the start, with the same key, is on turn when its turn comes and its moves are accepted.
- **AC-NET-36** (planned) A move link that carries a `genesis` with `after` set imports the new game for a peer that holds the finished one.

#### Playing at different times

Without a mailbox, a move passes only between browsers that are online together. Two things soften that:

- **Players carry moves for each other.** If A plays while B is online, and B is later online with C, C gets A's move from B. Play at different times works whenever online times overlap in a chain.
- **Move links.** A move is a small signed message, so the app can put it in a link. The player posts the link in the chat, and anyone who opens it has the move imported. No connection, no handshake, and nobody else needs to be online.
  - A move link carries every move since the sender's previous one, so anyone who was up to date a round ago is up to date again.
  - Someone further behind gets "you're missing earlier moves" and catches up by opening the earlier links, by connecting live, or from a sync file exported by any player.
  - Links are written as changes to the table, not the whole table, to stay short. Past about 2,000 characters the app offers a file instead.

#### What option B gives up

- **Guaranteed connection.** There's no fallback relay, so a player on a strict network who can't reach anyone in the group directly can't join live. Move links still work for them.
- **Open-a-link joining.** It's two messages each session.
- **A mailbox.** Covered only by overlap and move links.

#### Adding an introducer later

A public service can carry the two handshake messages automatically, so joining and rejoining become open-a-link again. It sees about 1 KB of connection details and no game data. This is what Trystero does over Nostr relays, BitTorrent trackers or MQTT brokers. Nothing else in option B changes, and hand-passed links remain the backup.

## Messages are Nostr events

Using the Nostr event format (NIP-01) for every message gives hashing, canonical serialisation and signatures for free:

- **ID:** SHA-256 of the serialised event. This is the hash that later moves point at.
- **Signature:** BIP-340 Schnorr over secp256k1. Relays verify it too.
- **Kinds:** one kind in the stored range (1000–9999) for everything durable, and one in the ephemeral range (20000–29999) for presence.
- **Room tag:** a single-letter tag (relays index those) holding `H(roomSecret)`, so peers can filter by room without the relay learning the secret.
- **Content:** JSON encrypted with a key derived from the room secret (AES-256-GCM via WebCrypto). Relays see ciphertext, sizes, timing and per-room public keys.
- **Expiry:** an expiration tag (NIP-40) of about 30 days, to be a good guest on public relays.

Libraries: `nostr-tools` (events, relay pool), WebCrypto, IndexedDB.

Under option B the same signed event format is used, because the ID and signature are what the log needs. Kinds, room tags, expiry and content encryption only matter when a relay is involved; direct connections are already encrypted.

## Rooms and identity

- **Room:** the URL fragment holds a random 128-bit room secret: `site/#<secret>`. Fragments are never sent to the web server. The room key and room tag are derived from it. The link also carries the relay list, so everyone uses the same relays.
- **Player identity:** each browser keeps one master secret in local storage and derives a **separate key pair per room**. A player's seat is their public key. Rooms can't be linked to each other by key.
- **Rejoining** is automatic: same browser, same key, same seat.
- **One writer per identity:** the Web Locks API stops two tabs of the same browser both signing moves.
- **Lost key** (cleared storage, new device): the other players can vote to rebind the seat to a new key. Same vote mechanism as skips.

## Starting a game

1. Players open the link and post `join {name}`.
2. Whoever set up the room posts `genesis {config, seats, names, relays, protocol version}`. Its event ID is the **game ID**. The creator has no special power afterwards.
3. **Shuffle seed by commit and reveal.** Each seat posts `ready {H(r)}` for a random `r`; once all are in, each posts `reveal {r}`. The seed is `H(gameId ‖ r_1 ‖ … ‖ r_P)` in seat order. Nobody can pick or grind the shuffle. A player who refuses to reveal just blocks the start, visibly; the creator posts a new genesis without them.
4. The game starts from `engine.init(config, P, seed)`. Seats are fixed; latecomers spectate until the next game.

A first build can skip step 3 and put a seed in `genesis`. It costs fairness only against a creator who cheats.

## The log

| Message | Author | Content | Stored |
|---|---|---|---|
| `join` | Anyone with the link | `name` | Yes |
| `genesis` | Room creator | Config, seats, relays | Yes |
| `ready`, `reveal` | Each seat | Seed commitment, then the value | Yes |
| `move` | The seat on turn | `game, turnNo, prev, move, stateHash` | Yes |
| `vote` | Any seat | `game, kind: skip / drop / rekey, prev, target` | Yes |
| `again` | A seat of a finished game | `after` (the finished game's ID); see "Playing again" | Yes |
| `chat` | Seats and spectators | `text` | Yes |
| `presence` | Any seat | `tip` (latest move seen) | No (ephemeral) |

A `move` is valid when:

- `prev` is a valid node, and the author is the seat on turn in that node's state;
- the signature checks;
- `engine.apply` accepts the move;
- `stateHash` matches the state the validator computes.

Invalid messages are ignored by everyone. Since everyone runs the same checks, no referee is needed.

### Votes

Skipping a slow player, dropping a player who left, and rebinding a lost key all work the same way:

- A seat posts `vote {kind, prev, target}`.
- When votes from **more than half of all active seats** exist for the same `(kind, prev, target)`, the action takes effect as a node in the history with a deterministic ID, `H(prev ‖ kind ‖ target)`. Later moves point at that ID. The target's own vote doesn't count.
- The threshold is a strict majority of everyone, not of "the others". Two halves of an even split (5 and 5) then can't both skip each other's players; both pause instead.
- Votes only accumulate, and "threshold reached" can't become false again, so this stays a CRDT. Which votes a peer happened to see first doesn't matter.
- With 2 players no vote can pass (it would need both). A 2-player game simply waits for the absent player, which is the right behaviour: there's no one else to play.
- **The client is the guard against frivolous votes**, not the protocol (owner, 2026-12-26). The protocol counts any majority; the client offers skip only once the player's turn time has run out, and drop or rekey only for a player who has been away for a while. How long "away" is per pace mode is still open (`DECISIONS.md`, O-13).

### Which history wins

Two valid messages can point at the same `prev`. That's a fork. Every peer resolves forks with the same rule, so everyone with the same messages picks the same history:

1. **The longest valid chain wins.**
2. At equal length, look at the first place they differ: **a real move beats a vote node**, then the lower ID wins.

Why this is safe:

- **Nobody can extend a chain alone.** Each turn needs the signature of the one seat on turn (or a majority vote). A chain grows only if successive players choose to build on it, and honest clients always build on the winning chain they know.
- **A move is settled once the next player has built on it**, as far as the mover is concerned: a player who later publishes a different move for the same turn (a take-back) loses on length. Their two signed messages are also proof of what they did, which the UI can show. This doesn't protect the move from a majority that never saw it (see "Simulator findings" below).
- **A real move by the majority side is never undone.** Suppose the players split into groups and one group has a majority. Say the next k seats on turn are all outside it. Those players can add at most k moves before they need a majority-side seat, and they can't pass votes. The majority must skip those k seats before it can add a real move, so once its chain contains one it is at least k + 1 long and wins. The majority's chain can lose only while it is all skips, which is the right outcome: those players did play.
- **No majority anywhere** (an even split, or everyone isolated): no votes pass, each group stalls at the first seat it's missing, and the game pauses until they reconnect.
- **What can be undone:** a move by a player who was skipped by a majority before the move reached the voters and the next player. They see "your turn was skipped" and lose that move. During a split this includes every move made on the minority side, even ones the next player built on.

Forks also come from honest accidents (a player whose browser lost its state and moved again). The same rule covers them. To make them rare, a client writes its move to local storage before publishing, and re-publishes that move after a reload instead of making a new one.

### Implementation notes

The log lives in `src/net/log`, and the simulator in `src/net/sim`. Choices the text above left open:

- **The engine seam** is `GameRules` in `src/net/log/rules.ts`: `parseConfig`, `parseMove`, `init`, `seatOnTurn`, `isActive`, `apply`, `skip`, `drop`, `stateHash`. The real engine answers it through an adapter; see "The engine behind the log". `parseConfig(raw, seatCount)` gets the seat count because a config is only valid for a given number of hands, and `init` can fail (a config that doesn't deal, a bad seed): a genesis whose `init` fails is rejected as a whole. `parseMove` must refuse `skip` and `drop`, which only vote nodes produce. The seed is passed as 64 hex characters; the adapter turns it into bytes.
- **Events held for a missing parent.** An event whose `prev` isn't known yet is kept only if its signer holds a seat at genesis or was bound to one by a rekey the peer has seen; at most 4,096 such events per signer are held (a whole game is a few hundred), oldest first; a sync that arrives in a bad order drops the rest and picks them up on the next sync. Anything else is rejected, not stored or forwarded. When a parent turns out invalid, every event waiting on it is rejected too. Together these keep anyone who merely holds the room link from filling every peer's memory and bandwidth.
- **Event kind** 7411 for every durable game message. Content is JSON: `genesis {v, config, seats, seed}`, `move {game, turnNo, prev, move, stateHash}`, `vote {game, kind, prev, seat, key?}`, checked with zod. `join` ("The room log"), `again` and the `after` field of `genesis` ("Playing again") are built; `ready`, `reveal`, `chat` and `presence` aren't yet.
- **`turnNo`** is the new node's depth (genesis is 0), so vote nodes count.
- **Vote node ID** is `SHA-256("vote|" + prev + "|" + kind + "|" + target)`, where the target is the seat, or `seat:newKey` for a rekey.
- **Who may vote:** an active seat, using the key bound to it at `prev`. A skip must name the seat on turn at `prev`; drop and rekey must name an active seat; a rekey can't bind a key that already holds a seat.
- **Rejections are remembered only after the signature checks**, so a forged event that reuses a real event's ID can't get the real one ignored.
- **The simulator** uses a fast fake signature by default (real Schnorr costs about 1 ms per check); one test runs real signatures end to end.

### The engine behind the log

`engineRules` in `src/net/log/engine-rules.ts` answers `GameRules` with `src/engine`. It turns untrusted JSON into checked values and the hex seed into bytes, and holds no game rules of its own. The game state in every node is the engine's `GameState`, and a move's `stateHash` is the engine's.

- The config in `genesis` is the engine's `Config` (engine.md, "Data model"). Unknown fields are ignored, so they never reach the state or its hash.
- The move in a `move` event is `{"type": "draw"}` or `{"type": "play", "table": [[tile IDs], …]}`, with no other fields. The table is the whole table after the move.
- An engine error becomes the text `code: message`, so a rejected move says why.

**Acceptance criteria.** Unit tests in `src/net/log/engine-rules.test.ts`.

- **AC-NET-1** A config is accepted exactly when the engine accepts it for the number of seats, and only its known fields are kept.
- **AC-NET-2** Only a well-formed draw or play is accepted as a player's move. `skip`, `drop`, extra fields and anything malformed are refused.
- **AC-NET-3** The seed is 64 lowercase hex characters, and the deal is the engine's for those 32 bytes. Any other seed, or a start the engine refuses, is an error.
- **AC-NET-4** The seat on turn is the engine's, and is nobody once the game has a result.
- **AC-NET-5** A passed skip or drop vote has the effect of the engine's `skip` or `drop`.
- **AC-NET-6** An illegal move fails with the engine's error code and leaves the state as it was.
- **AC-NET-7** A whole game sent through the log as JSON, with a skip and a drop voted along the way, ends in the same state on every peer as the same moves made on the engine directly.

### Acceptance criteria for the log

Unit tests beside the modules in `src/net/log`. The simulator's criteria are under "Testing".

*Messages*

- **AC-NET-8** Only `genesis`, `move` and `vote` content with exactly the fields listed in "Implementation notes", plus the message type `t`, is read. Duplicate seat keys, extra fields and a `key` on anything but a rekey are refused.
- **AC-NET-9** An event is accepted only if it has the shape of a signed event and its ID and signature match its content.
- **AC-NET-10** A move is accepted only if it is signed by the seat on turn at `prev`, has the next `turnNo`, is legal, and carries the right `stateHash`.
- **AC-NET-11** Moves and votes can arrive in any order: one whose `prev` is unknown waits, and takes effect when its parent arrives.
- **AC-NET-12** Only keys that hold or have held a seat may have events waiting, at most 4,096 each. Others are rejected and not kept.
- **AC-NET-13** When a waiting event turns out invalid, everything waiting on it is rejected too.
- **AC-NET-14** A forged event that reuses a real event's ID doesn't stop the real one from being accepted later.
- **AC-NET-15** A genesis with a config or seed the rules refuse is rejected as a whole.
- **AC-NET-16** Once the game has a result, no move or vote on that node is accepted.

*Votes*

- **AC-NET-17** A vote passes with more than half of all active seats. The target's own vote doesn't count, and a voter counts once.
- **AC-NET-18** With 2 players no vote passes.
- **AC-NET-19** A skip vote must name the seat on turn. Passing moves the turn on.
- **AC-NET-30** A drop or rekey vote must name an active seat.
- **AC-NET-20** A passed drop removes the seat: it can't vote, and the majority is counted without it.
- **AC-NET-21** A passed rekey gives the seat to the new key: that key can move and the old one can't. A key that already holds a seat can't be given another.

*Forks*

- **AC-NET-22** The longest chain wins. At equal length, at the first difference, a move beats a vote node, then the lower ID wins.
- **AC-NET-23** Two moves signed by one seat for the same turn are reported.
- **AC-NET-24** The same events give the same winning chain in whatever order they arrive.

### Simulator findings

Run 2026-12-09 with 10 to 300 random schedules per property, 2–10 players. The four properties under "Testing" hold in the regimes where the text above makes them: the majority side's real moves were never undone, a take-back never won while the network stayed connected, and peers with the same events always picked the same history, including under loss, delays of 3T, splits, wiped peers and take-backs. What the wording promised beyond that:

1. **"Settled once the next player has built on it" is weaker than it reads.** In a split, the minority's moves are undone even when the next player built on them (6 of 4,187 moves across 100 random majority splits). In those runs, no move that a majority of seats had built on was ever undone. The UI should call a move settled only once a majority of seats have played on top of it, not when the next player has.
2. **A take-back can win when combined with a split.** A player who shows one move to the minority side and another to the majority side gets the majority's version, even after the next player built on the other. The two signatures are still on record as evidence.
3. **Votes from different sides of a split combine after it heals.** Neither side can pass a vote alone, but their votes on the same node add up once they reconnect. This looks harmless: if the player did move, their move beats the vote node at equal length; if they didn't, the skip was deserved.
4. **The skip timer needs `G` at least the worst one-way delay.** See "Timers and slow links".
5. **Rekey is the strongest vote.** At 3 players, two can rebind the third seat to their own key and play it. Owner, 2026-12-26: keep the majority. Games are between friends, and the client is the guard against booting someone for no reason (see "Votes").
6. **A win isn't final straight away.** A player who goes out while cut off loses the win if the majority had already skipped them and played on. Nobody can build on a finished game either, so its last moves never meet finding 1's "a majority has played on top" test. The UI needs another sign that a result is final, such as presence showing that a majority of seats has seen it. Owner, 2026-12-26: in timed games this needs nothing special, since a player who was cut off has simply run over their time and the skip stands; only untimed games need an "unconfirmed win" state (`DECISIONS.md`, O-14).

Repeated 2026-12-24 on the real engine in place of the toy game, with simulated players that use the engine's bot: 300 random schedules for each property in "Testing" (600 for the last) and 200 games per regime for the counts. Every property held, including in short games that end during a split. In majority splits, 15 of 8,478 moves were undone after the next player had built on them, and none after a majority had.

## Timers and slow links

Nothing in the protocol depends on a round-trip time, and no step needs a reply. The only clock is the turn timer.

- A peer's `presence` carries the latest move it has seen. That doubles as an acknowledgement.
- **Each voter times player X locally, starting when it learns X has seen the turn** (X's presence shows the new tip). If X never acknowledges, the clock starts after a cap `G`.
- A voter posts a skip vote when `T` has passed on that clock. X's client warns before the deadline and auto-draws just before it.
- Slow links don't cost X thinking time: X's clock starts when X has the turn, not when it was sent. No clocks need to be synchronised, because author timestamps are used only for display.
- The guarantee, checked in the simulator: with one-way delays of at most `d`, where `d ≤ G`, a player who moves within `T − d` of seeing their turn is never skipped. Delays longer than `G` can get a timely player skipped, so `G` must cover the slowest link in the mode.

| Mode | T (turn time) | G (cap for unacknowledged turns) |
|---|---|---|
| Live | 2 min (1 min optional) | 30 s |
| Slow links | 5 min | 2 min |
| By mail | 24 h or none | Same as T |

- **Repeat absences:** after two skips in a row for the same player, voters drop to `T = 0` for them until they move again, so the table isn't held up every round.
- **Gone for good:** a `drop` vote removes the seat and returns its rack to the pool.

Presence drives the UI only (online, away, last seen). A wrong guess about who's online has no effect on the game.

## Sync and storage

- **On open:** connect to every relay in the link, fetch all the room's events, verify, decrypt, validate, store in IndexedDB, then subscribe for new ones. A whole game is a few hundred events of 1–3 KB.
- **Publishing:** write to IndexedDB first, then send to every relay, retrying until at least one accepts.
- **Repair:** a peer that holds events a relay lacks re-publishes them. Anyone can, since events carry their own signatures. The game survives as long as one relay or one browser still has the log.
- **Live preview (optional):** throttled ephemeral events showing the current player's in-progress table. Display only, and off in slow-link mode.

## Secrecy

In Rummikub the table is public. What could be hidden is each rack and the pool order.

| Level | Racks hidden from | Played tiles checked by | Works with delay | Cost |
|---|---|---|---|---|
| 1. UI only (default) | No one with developer tools | Everyone, immediately | Yes | None |
| 2. Dealer plus audit | Everyone except the dealer | The dealer immediately; everyone at the end | Yes, but each draw waits for the dealer | ~100 lines |
| 3. Mental poker | Everyone | Everyone, immediately | Each draw needs shares from t of n players | 500–1,000 lines, no ready-made library |

- **Level 2:** the dealer commits to a secret seed before the players reveal theirs, sends each drawn tile encrypted to the drawer, and reveals the seed at the end so everyone can replay and audit the game. The dealer becomes a dependency: draws wait for it, and if it leaves, it has to hand its seed to someone.
- **Level 3:** every player encrypts and shuffles the tiles in turn (ElGamal on an elliptic curve). Drawing position k needs a decryption share, with a proof, from the other players. Threshold keys (t of n) let draws proceed with some players absent; players can also publish their share for the next draw as soon as a turn starts. Higher t means more secrecy and less tolerance for absence.
- No encryption scheme removes the underlying constraint: for one player alone to learn a tile, someone else must release something at draw time or in advance.
- The log is already shaped for this. "Draw pool position k" and "reveal with proof" are the same entries at every level; only who supplies the tile changes.

## Security posture

- **Protected:** outsiders can't read a room or post into it; nobody can sign a move for someone else's seat; nobody can rig the shuffle (with commit and reveal); history can't be rewritten once the next player has moved.
- **Not protected at level 1:** anyone in the room can read every rack from the data; consecutive players who collude can rewrite their own recent moves, leaving signed evidence.
- **Relays learn:** that a room exists, how active it is, and the per-room public keys. Not names, moves or chat.

## Risks to test first

1. **Public relays accepting and keeping a custom event kind.** Policies differ by relay and change over time: some filter kinds, rate-limit, or require payment, login (NIP-42) or proof of work (NIP-13). A half-day spike should publish to a candidate list, read back immediately and a day later, and pick 4–5 that work. The fallbacks are other relays, the WebRTC path, or running a small relay.
2. **Option B: how long a handshake half stays usable.** The request has to survive while a person sends the reply. On some browsers the window may be as short as about 30 seconds, which decides how much time pressure the joining flow has to hide. A local test here failed to run (the sandbox browser hung on WebRTC), so this needs real devices: two phones and a laptop, on different networks, with delays of 10 seconds to 5 minutes.
3. **Option B: chat apps with built-in browsers.** A link opened inside one can't reach the waiting tab. Test the common apps and confirm the Paste fallback covers them.
4. **Notifications for by-mail play.** A closed tab can't be woken without a push service. An open or background tab can show a browser notification. Beyond that, players tell each other, or the game posts to a third-party notification service (an optional extra).
5. **Engine determinism across browsers.** Covered by `stateHash` and fixed test vectors.

## Testing

- **Simulator:** the in-memory transport with programmable delay, loss, duplication, reordering and partitions. Ten peers in one process.
- **The players** use the default tile set for their number and the engine's bot, and sometimes draw when they could play.
- **Properties to check under random schedules** (`src/net/sim/properties.test.ts`):
  - **AC-NET-25** With players who move in time on reliable links, every peer ends on the same history and nobody is skipped.
  - **AC-NET-26** On a connected network, a take-back never wins once the next player has moved.
  - **AC-NET-27** When a split leaves one side a majority, no real move that side has on its chain by one of its own players is ever undone, and play goes on as one game, also when games end during the split.
  - **AC-NET-28** When a split leaves no side a majority, no vote passes while it lasts, and play goes on as one game.
  - **AC-NET-29** Under loss, long delays, splits, wiped peers and take-backs together, peers holding the same events pick the same history.
- **Real networks (run by you):** friends on different networks; one on a phone hotspot; one who closes the tab for an hour mid-game.

## The first online build

**Requirement.** Friends on different devices play one game live, over option B, from the room link to the result, with nobody's device in charge. This is handoff step 4. Votes in the UI, presence, by-mail play and Play again come after it (step 5); this build only has to leave room for them. Written and approved by the owner on 2026-12-26.

**Scope.** In: rooms and per-room keys, joining by request and welcome links, a membership check, introductions, syncing the log over data channels, storing it, the lobby and start (seed in `genesis`, owner's choice O-4), and a network `GameSource` behind the existing screens. Out: vote buttons and turn timers in the UI, presence beyond "connected or not", move links, chat, Play again, commit-and-reveal, relays.

### Where the code lives

The rule stays: pure logic in `src/net`, browser APIs outside it.

| Part | Where | Pure? |
|---|---|---|
| Wire messages and their schemas | `src/net/wire/` | Yes |
| Room identity: secret, room code, per-room keys, membership proof | `src/net/room/` | Yes (keys from injected bytes) |
| Peer set: sync, forwarding, introductions | `src/net/peers/` | Yes (talks to channels through an interface) |
| The room log: `join` events, the room's games, and the store the peer set syncs | `src/net/game/` | Yes |
| The network `GameSource`: log plus engine to `GameSnapshot` | `src/app/online/source.ts` | Yes (it builds the UI's types, which `src/net` may not import; like `src/local`) |
| WebRTC, BroadcastChannel, IndexedDB, Web Locks, localStorage | `src/app/online/` | No: the thin shell |

The parts in `src/net/peers/` run against the simulator's in-memory network in tests, the same way the log does, so sync and introductions are checked under delay, loss and splits before a browser is involved. `src/handshake-test/rtc.ts` moves into `src/app/online/`, and the test page uses it from there. The test page keeps its own tab-to-tab delivery: its links carry no room, and changing the page used for the phone tests isn't worth the risk. The room's delivery is `src/app/online/handoff.ts`.

### Rooms and keys

- **Room link:** `play.html#r/<secret>/<creator>`: the room secret (16 random bytes) and the creator's public key for this room (32 bytes), both base64url in the fragment, which the web server never sees. The room code is four characters from the 31-character alphabet `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (no 0, O, 1, I or L): character k is byte k of `SHA-256("room-code|" + secret)` modulo 31 (ui.md, "Room identity").
- **Master secret:** 32 random bytes in `localStorage`, made once per browser. A room's key pair is the secp256k1 key from `HKDF-SHA256(master, salt = secret, info = "bomkube room key")`, 32 bytes; in the rare case those bytes aren't a valid secret key, the info gets `|1`, `|2` and so on until they are. Same browser and room, same key, same seat. Clearing storage loses the seat until a rekey (step 5).
- **One writer:** a tab takes the Web Lock `bomkube-room-<code>` before signing anything. A second tab of the same browser in the same room shows "This room is open in another tab" and signs nothing.

### Joining

The flow is net.md's "The handshake" (joiner starts) on the codes `src/net/codec.ts` already makes:

1. A joiner opens the room link. Their tab makes a **join request** link: the room link plus `/q/<code>`. They post it in the chat.
2. A member taps it. The new tab hands the code to the member's room tab (BroadcastChannel, then Paste as the fallback, as the test page does), which makes a **welcome** link (`/w/<code>`) and shows it to post back.
3. The joiner taps the welcome link and the data channel opens.
4. The first message each way is `hello` with a **membership proof**: `HMAC-SHA256(key = secret, "bomkube hello|" + sessionId + "|" + own public key)`. A peer whose proof is wrong is closed at once and nothing it sent is kept. So a stray request link or a guessed code can't get anyone into a room they don't have the link to.

### Wire messages

JSON over one reliable, ordered data channel per pair, checked with zod on arrival. A message that fails the check, or is over 64 KB, is dropped and counted; three in a row close the connection. Nothing from a peer is trusted until the log has checked it (`src/net/log`).

| Message | Content | When |
|---|---|---|
| `hello` | `v`, own public key, proof, the tip it holds, and the public keys it is connected to | First message, both ways; sent again, with the new list, whenever the sender's connections change |
| `have` | IDs of the events it holds, at most 900 per message, and `more` while further `have` messages follow (a game is a few hundred events) | After `hello`, and after reconnecting |
| `events` | Signed events: at most 32, and no more than fit in 60 KB of JSON | Answering `have` with what the other side lacks, in batches; and forwarding a new event |
| `intro` | `to`, `from`, a request or welcome code | Introductions, below |

`presence` (step 5) and `chat` (later) are left out of this build. `hello`'s version is 1; a peer with another version is told so and closed, and the screen says "This friend has a different version of the game".

### Sync and forwarding

- **On connecting**, each side sends `have`, and answers the other's `have` with every event it holds that the other lacks, oldest first, in `events` batches. Events go through `History.add`, which already holds events whose parent hasn't arrived.
- **A new event** (a peer's own move, or one received for the first time) is sent to every connected peer except the one it came from. One already held is not forwarded again, so a message never loops.
- **Writing first:** a peer stores its own move in IndexedDB before sending it, and after a reload sends the stored move again instead of making a new one (net.md, "Which history wins").
- **Storage:** every valid or waiting event is stored per room in IndexedDB. Opening the room link again loads them through `History.add`, then syncs with whoever is online.

### Introductions

- Every `hello` lists the sender's peers, and a peer sends `hello` again to everyone whenever its own connections change. So when B connects to A, A's existing peers learn about B, and B learns about them.
- For every key K that a peer N lists and I'm not connected to, if my key is **lower** than K, I make a request code and send it to K in an `intro` through N; K answers with a welcome code through N the same way. Exactly one side of each pair starts, so two connections never cross.
- A forwards an `intro` only to a peer it is connected to, and only when `from` is the peer that sent it. An `intro` addressed to me is taken from any peer that has passed its `hello`.
- The connection an introduction opens must say `hello` with the key it was introduced as, or it is closed. A connection to my own key, or a second one to a key I'm already connected to, is closed too.
- The browser shell makes and accepts the codes behind a small interface (make a request for a key, answer one, accept a welcome), so the peer set runs on an in-memory network in tests.
- So a newcomer needs one manual exchange with any member, and everyone else connects through introductions: 9 manual exchanges for 10 players.
- A pair whose direct connection doesn't open within 20 s gives up on it for the rest of the session (O-16 may change this) and keeps getting each other's events through whoever both are connected to.

### Lobby and start

- The lobby (ui.md, `#lobby`) lists every key that has joined, with the name from its `join {name}` event: a signed event made when you first open the room, kept and synced in a room log beside the game history (a game's history starts at its genesis, so it can't hold them). The creator is the key in the room link; only their lobby can change the settings and press Start, and a `genesis` signed by any other key is rejected.
- Start posts `genesis {v, config, seats, seed, names}` with the seat keys in join order and 32 random bytes of seed from the creator (O-4). Everyone's screen moves to the game when its tab holds a valid genesis that seats it; a key without a seat watches.
- Joining after the start: the newcomer syncs the log and watches; seats are fixed until the next game.

### The room log

`src/net/game/` keeps everything a room syncs, behind the peer set's `EventStore`:

- **`join` events:** `{t: "join", v: 1, name}` in the same signed event format (kind 7411), signed by the joiner's room key, with the name cut to 32 characters. A tab signs one when it opens the room and again when the player changes their name. A key's name is the one in its latest `join` (by `created_at`, then ID); the lobby lists keys in the order of their first `join`.
- **Games:** a `genesis` without `after` counts only if the creator in the room link signed it; the latest of them (by `created_at`, then ID) begins the room's run of games, and Playing again adds the rest ("Playing again" › "How it is built"). Each game's moves and votes go to that game's `History`. Moves for a game whose `genesis` hasn't arrived wait, at most 4,096 of them.
- **Settings:** the creator picks the opening points (off, 30 or 50) on the default deck for the number of players; other lobbies say the creator picks the rules. The 6-colour deck waits for playtesting (engine.md).
- **Storage:** every event the room log takes is written to IndexedDB (database `bomkube`, one record per room and event ID) and loaded through the room log when the room opens, before any connection.
- **The room code** in the game's header is the same four characters as in the lobby (`GameSnapshot.roomCode`).
- **After a reload** the room tab shows the room's game from storage if it seats this browser's key, otherwise the lobby. Getting connected again takes a new request and welcome until rejoining is built (step 5, O-12).

### The network GameSource

`src/app/online/source.ts` implements `GameSource` (`src/ui/contract.ts`) from a `History` and the engine: the snapshot is the engine's `playerView` of the winning chain's tip for the viewer's seat, plus each seat's name, tile count and whether it is connected. `play` and `draw` are allowed only on your turn, are checked by the engine first (a refused move changes nothing and sends nothing), then signed, stored, added to the history and forwarded. A move is shown as settled once a majority of seats have built on it (net.md, "Simulator findings" 1). `vote`, `dismiss` and `chat` do nothing in this build.

### The browser shell

The part in `src/app/online/` that joins the pure parts to the browser. It comes before the lobby and the network `GameSource`, so until those land the room shows the lobby screen with who is connected and no Start button.

- **Routes:** `play.html#online` is Home for real rooms: your name and Create room (recent rooms come with storage). Create room makes a 16-byte secret, works out this browser's key for it and opens `#r/<secret>/<that key>`. Any `#r/…` link opens the room; the mock `#home` and `#lobby` stay as they are.
- **Your name** is kept in `localStorage` with the master secret. A join request carries it so the member can see who is asking: `/q/<code>/<name>`, the name as base64url of at most 32 characters of UTF-8 (longer names are cut). It is unchecked display text from a link someone sent you, shown and never trusted.
- **The room tab** is the tab that holds the room's Web Lock. It owns the peer set and every connection, answers join requests, and accepts welcomes. A tab that can't get the lock says "This room is open in another tab" and connects to nobody.
- **What the room tab shows:** the creator sees the lobby at once. Anyone else sees "Ask to join", then "Waiting for someone to let you in" with the request's 10 minutes counting down, until their first connection opens; then the lobby.
- **A link opened in a new tab** is handed to this browser's room tab over a `BroadcastChannel` named after the room code, and also left in `localStorage` for a room tab that is asleep and checks when it wakes. Each message names the room secret, and a room tab ignores any other room's.
  - A **request** link: the room tab answers it and sends the welcome code back, and the new tab shows "Let Sam in?" with the welcome link to send. If no room tab answers within 2 s and the lock is free, the new tab becomes the room tab itself and answers.
  - A **welcome** link: the room tab acknowledges it and accepts it, and the new tab says "Connected. Go back to your game tab". If nothing answers within 2 s, the new tab shows the link to copy and paste into the waiting tab (Paste link).
- **Connections:** one `RTCPeerConnection` and one data channel per peer, with the STUN servers the test page uses. Codes are the test page's compact codes, with full codes when a compact one can't be made. An introduction's connection that hasn't opened after 30 s is closed; a manual request lives for its 10 minutes.
- A peer closed for another version shows "This friend has a different version of the game".

### Acceptance criteria

Node tests in `src/net/**`, with the parts in `src/net/peers/` run on the simulator's network; browser tests in `e2e/` with two or three tabs on one machine (a smoke test only: it proves nothing about NAT, see `AGENTS.md`).

- **AC-NET-37** The same room secret always gives the same four-character room code, which uses only the allowed characters; the same master secret and room secret always give the same key pair, and two rooms give different keys.
- **AC-NET-38** A `hello` whose membership proof doesn't match the room secret closes the connection, and no message from that peer reaches the history. So does any other message before a valid `hello`.
- **AC-NET-39** A wire message that fails its schema or is over 64 KB is dropped without effect; three in a row close the connection.
- **AC-NET-40** After two peers holding different parts of a log connect, both hold the same events, sent in batches of at most 32 events and 60 KB.
- **AC-NET-41** A new event reaches every peer connected to its author directly or through others, and no connection carries the same event in the same direction twice (a reconnection may resend what was lost in flight).
- **AC-NET-42** Under random delays, cut connections (losing what was in flight) and reconnections, peers that end up connected end up with the same events and the same winning chain. A data channel is reliable and ordered, so loss and duplication only happen across a cut.
- **AC-NET-43** When a newcomer connects to one member of a room, it ends up connected directly to every member it can reach, with the lower key of each pair making the request, and with one manual exchange in total.
- **AC-NET-44** An `intro` is forwarded only to a connected peer it is addressed to, and only when it came from the peer it names as `from`.
- **AC-NET-45** A peer's own move is stored before it is sent, and after a reload the stored move is sent again rather than a new one being made.
- **AC-NET-46** A `genesis` from the room's lobby seats the keys in join order with the creator's seed; every peer that holds it shows the same first snapshot for each seat.
- **AC-NET-49** A `genesis` signed by any key but the creator's in the room link is rejected; `join` events sync between peers like game events.
- **AC-NET-47** The network `GameSource` refuses a play or draw out of turn or that the engine rejects, without signing or sending anything; an accepted one is signed, stored and sent once.
- **AC-NET-51** The lobby lists every key that has a `join`, in the order of its first `join`, under the name in its latest one; `join` events with a bad name or signature are refused.
- **AC-UI-55** In a browser: after a move, reloading the room tab shows the game again from storage, with the move made and no new one signed.
- **AC-NET-48** A peer with a different `hello` version is closed with a reason saying so, and the version it sent; the browser shell shows the message.
- **AC-UI-49** In a browser: two tabs join one room by request and welcome links, the creator starts, and each tab plays a turn that the other tab then shows, with neither tab passing another link.
- **AC-UI-50** In a browser: a third tab joins with one request and welcome exchange and ends up connected to both other tabs.
- **AC-UI-51** In a browser: a second tab of the same browser in the same room says the room is open in another tab and can't play.
- **AC-NET-50** A join request link carries the joiner's name, cut to 32 characters, and reads back the same; a link without a name, or with a name that isn't valid base64url or UTF-8, reads as no name, and the room and code still read.
- **AC-UI-52** In a browser: a request link opened in a new tab of the member's browser shows "Let <name> in?" with a welcome link made by the room tab; the welcome link opened in a new tab of the joiner's browser says "Connected" and the joiner's room tab shows the lobby.
- **AC-UI-53** In a browser: a request link opened when the member's browser has no room tab open makes the new tab the room tab, and the joiner still connects.
- **AC-UI-54** In a browser: a welcome link that no room tab answers shows the link to copy, and pasting it into the waiting tab connects.

### Open questions

- **O-16:** is the 20 s give-up on a direct connection right, or should a pair keep retrying? (owner decides after the phone tests, risks 2 and 3)
- **O-17:** should a watcher who joined after the start be offered a seat in the next game automatically? (owner decides; ties in with Play again)

## Build order

1. Transport spike: the relay test (risk 1) for option A, or the handshake tests (risks 2 and 3) for option B.
2. Engine and its tests.
3. Log, validation and fork choice, against the simulator. Steps 2 and 3 don't depend on the transport.
4. The chosen transport, rooms, start-up, live play.
5. Votes (skip, drop, rekey), presence, play at different times.
6. Optional: the other transport, secrecy level 2, then level 3.

## Open decisions

All four were settled by the owner on 2026-12-26 (`DECISIONS.md`, O-1 to O-4):

1. **Transport:** option B, hand-passed links, made as smooth as possible. Relays or an introducer may come later; a serverless function is the backup if one is ever needed.
2. **Secrecy:** level 1 for now.
3. **Default mode:** live (2 min), with slow-link and by-mail as lobby options.
4. **Seed:** in `genesis` for the first build; commit-and-reveal later.
