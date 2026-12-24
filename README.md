# @phlix/syncplay

[![CI](https://github.com/detain/phlix-syncplay/actions/workflows/ci.yml/badge.svg)](https://github.com/detain/phlix-syncplay/actions/workflows/ci.yml)
[![Version](https://img.shields.io/github/v/tag/detain/phlix-syncplay?label=version&sort=semver)](https://github.com/detain/phlix-syncplay/tags)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

The single shared, canonical implementation of the **Phlix SyncPlay** wire
protocol + NTP time-sync for JavaScript clients (mobile / React Native,
windows / Electron, tizen / Vite).

It eliminates the protocol drift that accumulated across clients (Windows
missing message types and reading `group_state` flat; Tizen inventing
`member_joined`/`member_left` and wrapping sends as `{type,data,timestamp}`;
Roku using a wrong `syncplay.` dot prefix over HTTP-POST). **The PHP server is
the source of truth** — this package mirrors it exactly.

- **No framework deps.** Pure TypeScript, usable in RN/Metro, Electron
  renderer, and Tizen Vite.
- **Transport-agnostic.** WebSocket is *injected* — you pass a `send` function
  and call `handleIncoming(raw)` per frame. The library never imports a WS lib.
- **Deterministic.** The clock is injected (`now: () => number`); no
  `Date.now()` / `Math.random()` at module scope.

See [`SPEC.md`](./SPEC.md) for the full wire-protocol documentation.

## Security

**This library performs NO authentication and NO authorization** — it is a
transport-agnostic protocol codec with no socket and no view of credentials.
All security is a **server responsibility**:

- The server MUST authenticate the WebSocket connection **before** accepting any
  `syncplay_*` frame.
- `password_hash` (on `createGroup` / `joinGroup`) is an unsalted SHA-256 hex
  string that is **replayable** — a weak *group gate*, never an identity.
- `member_id` / host ids are **self-asserted on the wire**; the server MUST
  derive the effective identity from the authenticated connection and authorize
  host-only actions by connection identity, not by the client-claimed id.
  Client-side, that law has a mirror obligation: the `memberId` you hand
  `SyncPlayClient` MUST be the id the server derives for your connection —
  see "Identity contract (`memberId` ↔ `your_id`)" under Usage.
- Peer-supplied display strings (`group_name`, `member_name`, chat/info
  `message`) are passed through unescaped — **consumers MUST sanitize before
  rendering**.

See [`SPEC.md` §8 Security model](./SPEC.md#8-security-model) and
[§9 Server-derived identity contract](./SPEC.md#9-server-derived-identity-contract-member_id--host_id)
for the full contract.

## Install

`@phlix/syncplay` is distributed as a **git-tagged dependency** (not published to
npm). Pin an exact tag:

```jsonc
// package.json
{
  "dependencies": {
    "@phlix/syncplay": "github:detain/phlix-syncplay#v0.1.11",
    "@phlix/contracts": "github:detain/phlix-contracts#v0.5.9"
  }
}
```

`@phlix/contracts` is a **required peer dependency** (range `"*"`): the shipped
type declarations re-export types from it, so TypeScript consumers must install
it themselves. Neither package is published to the public npm registry — a bare
install that lets npm try to resolve the `"*"` peer from npmjs.org fails with
E404 — so the github: pin above is load-bearing, not decoration: install
succeeds only when your tree carries its own `github:detain/phlix-contracts#...`
pin. The range is `"*"` because GitHub tags cannot be matched by semver ranges;
pin the exact contracts tag directly. The package declares no `engines` floor: the published `dist/` is
dependency-free ES and runs on any runtime with `WebSocket`; the Node 22.12 floor
applies only to this repo's dev/test toolchain (vitest 5 / vite 8).

```sh
# development setup only — clone THIS repo and `npm install` to run its own
# lint / typecheck / build / vitest toolchain. Consumers never run this: they
# add the pinned dependency above to their own package.json and install there.
npm install
```

## Connecting

The library owns no socket — you dial the WebSocket, and the handshake MUST
carry your credential: both listeners reject the upgrade **before the 101**
without it (nothing is ever read on an unauthenticated connection). Browsers
(and React Native) cannot set an `Authorization` header on a WebSocket
upgrade, so the bearer token rides as the second `WebSocket` constructor
value. See [`SPEC.md` §8.4](./SPEC.md#84-websocket-credential-carrier-server-8097-vs-hub-relay-8804)
for the full carrier law.

**Direct — server `:8097`:**

```ts
const ws = new WebSocket('wss://phlix.example:8097/api/v1/syncplay/ws', ['bearer', jwt]);
```

`:8097` is the SyncPlay listener — the HTTP API port has no WebSocket upgrade.
The `Sec-WebSocket-Protocol: bearer, <jwt>` two-entry subprotocol is the
estate target carrier; the server answers the 101 with the `bearer` marker
only, never the token. The legacy `?token=<jwt>` query is **refused by
default** on `:8097` since CP-024 PHASE B — it rides only where an operator
has explicitly opted it in through the gate ladder SPEC §8.4's carrier table
documents: EXPLICIT env `PHLIX_WS_QUERY_TOKEN` > ADMIN row
`auth.ws_query_token` (read live per handshake) > shipped **DENY**, the only
shipped default (gate SSOT `QueryTokenGatePolicy::allowsQueryCarrier()` in
phlix-server). Never build against it even on an opted-in host: a URL-borne
credential leaks into access/proxy logs and handshake diagnostics, so it
**MUST NOT be added to new code paths**.

**Via hub relay — `:8804`:**

```ts
const ws = new WebSocket(`wss://hub.example:8804/syncplay/${serverId}`, ['bearer', relayToken]);
```

The hub relay speaks the same protocol but accepts the bearer subprotocol (or
an `Authorization: Bearer` header — non-browser runtimes; SPEC §8.4) **only** —
a `?token=` query is refused there by design. Each relay socket is
scoped to one server (`{server_id}` in the path) and one hub account.

**TLS duty on non-browser runtimes.** A browser verifies the `wss://` TLS
chain for free; React Native (Hermes), Electron and Tizen WebSocket stacks
historically do NOT — certificate checking there is runtime-configurable and
has shipped disabled. Every consumer dial MUST verify the server's TLS chain
on both `:8097` and `:8804`: no `rejectUnauthorized: false`, no
Tizen `ignoreAllCertifications`-style hatch, no pinning bypass. The bearer
token rides the handshake and `password_hash` rides the create/join frames
(SPEC §8.2), so an unverified chain hands a man-in-the-middle an account
credential and a replayable room key.

## Usage

```ts
import { SyncPlayClient } from '@phlix/syncplay';

// Dial per "Connecting" above (SPEC §8.4): the credential rides the bearer
// subprotocol, never in the URL.
const ws = new WebSocket('wss://phlix.example:8097/api/v1/syncplay/ws', ['bearer', jwt]);

// IDENTITY LAW (SPEC §9, "Identity contract" below): `memberId` MUST be the
// id the server derives from the AUTHENTICATED CONNECTION — on `:8097` that
// is your account user id (the JWT subject your auth layer already holds
// from login / GET /auth/me; the create/join ack echoes it back as
// `your_id`). NEVER fabricate a value here — a mismatched id is the estate's
// dead-host bug: `isHost()` stays false for a true host and your own echoed
// commands double-apply.
const memberId = authSession.userId; // = JWT subject, e.g. '8f2a…-uuid'

const client = new SyncPlayClient({
  send: (message) => ws.send(JSON.stringify(message)),
  now: () => Date.now(),
  memberId,
  memberName: 'Alice', // optional; defaults to 'Host' if omitted (also for joiners)
  onState: (group, yourId) => {
    // `yourId` is the identity the server stamped for THIS connection
    // (phlix-server `SyncPlayManager.php:1853`/`:1909` @ `a63dc0db`). Reconcile
    // — if it ever differs from the id you passed, you have a ghost identity:
    // `client.adoptServerIdentity(yourId)` installs the server's answer (see
    // `onIdentityMismatch` below and the identity contract), or gate host UX
    // on `group.host_id === yourId`.
    /* render group (`group.members` normalized to an array; `group.queue` delivered per producer — SPEC §4); you are yourId */
  },
  onIdentityMismatch: (serverYourId, clientMemberId) => { /* fires per accepted group_state whose stamped `your_id` contradicts this client's CURRENT id — AFTER that frame's onState; the ghost-identity alarm, and the intended call site for `adoptServerIdentity` (SPEC §9.2) */ },
  onSync: ({ offset, latency, isStable }) => { /* time-sync status */ },
  onSyncDegraded: (consecutiveRejections, reason) => { /* two classes, one hook: 'rejected_pong' — fires per matched-but-rejected ping round (rtt outside SPEC §5's window, or a pong with no usable server_time); 'unanswered_ping' — fires ONCE when 2 consecutive ping rounds age out of the SPEC §10.1 single-flight slot with no pong at all (the silent partition: a half-open transport frees the slot via timePingAllowed and used to produce zero events). Streaks reset on any accepted sample or any pong answering the outstanding round, and on onDisconnect (not on destroy) — consumer owns the rejection threshold. Prefer the event; the polling escape hatch is getTimeSync().getSampleAgeMs() — ms since the last accepted sample, null with none */ },
  onPlaybackCommand: ({ type, position, serverTime }) => { /* apply locally */ },
  onMemberJoined: ({ id, name }) => {},
  onMemberLeft: ({ id, name }) => {}, // roster diff inside a same-group group_state (SPEC §6 leave law)
  onHostChanged: (hostId) => {},
  onError: (code, message, details?) => {}, // the wire `error_code` + an advisory message + the frame's optional structured `details` object ("by how much / what limit" context — `undefined` when the frame carried none or the value was not a plain object) — branch on the CODE, never the English text (SPEC §4.6; "Error codes are the contract" below)
  onInfo: (message) => { /* syncplay_info text frames (member-join INFOs also drive onMemberJoined) */ },
  onMemberTyping: (memberId, isTyping) => {},
  onChat: (memberId, memberName, message, timestampMs) => { /* every accepted message, INCLUDING your own echo (fan-out includes the sender) — render chat from here only */ },
  onQueueChanged: (queue) => { /* wholesale queue replacement; also folded into getGroup().queue; [] = cleared */ },
  onHostTransfer: (currentHostId, newHostId) => {}, /* defensive-only arm: zero live inbound producers — SPEC §3 types the frame client → server and BOTH carriers announce a voluntary transfer via a broadcast group_state (the new host rides group.host_id into onState); build transfer UX on onState — host_elect/onHostChanged fire only on host DEPARTURE */
  onPlaybackSync: (memberId, position, isPlaying, serverTime, nudge) => { /* `nudge` = server-directed S446 soft correction ({drift_ms, direction, suggested_rate, tolerance_ms, cooldown_ms}); undefined unless the `:8097` server unicasted it to THIS member — apply suggested_rate, never seek (SPEC §4) */ },
  onNudge: (memberId, nudge) => { /* the dedicated, un-missable S446 hook (phlix-syncplay-017): fires AFTER onPlaybackSync for the same frame, ONLY when it carried a nudge — the same normalized object by reference; bind the rate-correction policy here, not on the 5th arg above (SPEC §4.2) */ },
  onTimeSync: (state) => { /* { memberId, groupId, serverTimeSec, offsetMs, latencyMs, driftRate, isStable } */ },
  onGroupList: (groups) => { /* [{ id, name, member_count, has_password, current_media, is_playing }] — live producer row, SPEC §4 */ },
  onUnknownFrame: (frame) => { /* non-SyncPlay types, e.g. the hub relay's `pending_command` — plus the four canonical types with no inbound arm (`group_create`/`group_join`/`group_leave` echoes, stray `time_ping`), surfaced as unknown-to-this-client; see the option docblock */ },
  onFrameDropped: (reason, frame) => { /* the no-silent-drop law: 'undecodable' | 'malformed' inbound refusals, 'send-failed' when the send seam throws — see the option docblock */ },
  onDisconnect: () => { /* UI hook, e.g. show a "reconnecting…" banner */ },
});

ws.onmessage = (e) => client.handleIncoming(e.data);
ws.onopen = () => {
  client.pingTime();                 // schedule this every ~10–30s
  client.createGroup('Movie Night'); // or joinGroup(groupId)
};

// Host-only controls (the server rejects non-hosts with NOT_HOST — the gated
// set is play/pause/seek/queue/transfer, SPEC §9 item 2):
client.sendPlay(positionMs);
client.sendPause(positionMs);
client.sendSeek(fromMs, toMs);
client.seekTo(toMs); // one-arg seek: origin is the cached group's `playback_position` (no fabricated `from_position: 0`); shares sendSeek's coalescing window; `false` with no cached group
client.sendQueue([{ media_id: 'm1', media_info: { title: 'Pilot' } }]); // replaces the queue; throws TypeError on malformed input
client.transferHost('member-b');       // hand the host role over (host only); throws TypeError on malformed input
client.listGroups();                   // any time; reply lands on onGroupList

// Position report — ANY authenticated member may send it; NOT host-gated
// (state report, §9.1: the server ingests every member's position for the
// S446 drift policy and echoes the group state back to everyone):
client.reportPosition(positionMs, isPlaying);

// Group-chat surface (any member; identity is server-derived, SPEC §4/§9):
client.sendChat('popcorn tonight?');   // your message arrives back via onChat
client.sendTyping(true);               // peers see it on THEIR onMemberTyping
```

**Error codes are the contract.** `onError`'s first argument is the wire's
`error_code` — the ONLY field live emitters set; `code` is the RETIRED
historical name, read last purely as tolerance for stale senders (SPEC §4.6).
Branch on the **code**, never on the English `message`: the message is
advisory display text, and being server-supplied it must be sanitized before
rendering regardless (SPEC §8.3's display-string law). Two families arrive on
the wire: the registry-SSOT dotted codes (`syncplay.*`, `hub.*` — minted in
exactly one place, the `@phlix/contracts` error-codes registry; additions
cascade through contracts) and the pre-registry SCREAMING_SNAKE per-handler
codes that are still sent (`NOT_HOST`, `NOT_IN_GROUP`, `NOT_AUTHENTICATED`,
`UNKNOWN_MESSAGE`). The package re-exports the typed union
`SyncPlayErrorCode` from `@phlix/contracts` (legacy SCREAMING 12 ∪ dotted
twins 8 = 20 names; the set is identical at the `#v0.5.7`, `#v0.5.8` and
`#v0.5.9` pins) for type-switch ergonomics — the wire field itself
deliberately stays a free `string` (parse-don't-validate: contracts can mint
codes after your build pins this package), and the client's `'UNKNOWN'`
fallback sentinel is
deliberately NOT a union member.

The rest of the surface: `leaveGroup()` — returns whether the LEAVE frame
actually dispatched (`false` with no cached group), and always cancels a
pending coalesced seek; `isHost()` / `getGroup()` / `getMemberId()` (the
CURRENT identity — the ctor id unless `adoptServerIdentity()` replaced it; on
`:8804` adopt `yourId` per the identity contract below);
`adoptServerIdentity(serverYourId)` — installs the server-stamped id for every
live identity decision (`isHost()`, the echo suppressions, nudge addressing),
returns `true` only when a replacement actually happened, throws `TypeError`
on a non-string/empty id, is inert (`false`) once destroyed, and is NEVER
called by the class itself; `getTimeSync()` (the live `TimeSync` instance);
`getSynchronizedTime()`
(server-corrected clock in ms — the value the sync-ready outbound frames
stamp as `server_time`; with zero accepted TIME_PONG samples it is the raw local
clock and `isSyncReady()` is false, so the playback senders omit `server_time`
entirely — SPEC §5 sync-readiness law); `isSyncReady()` (that gate itself);
and `destroy()` (cancel the seek timer, reset time-sync, drop
the group; fires no `onDisconnect` callback — close your transport yourself,
and build the next client fresh rather than re-joining on an inert instance).

### Identity contract (`memberId` ↔ `your_id`)

Every id the server puts on an inbound frame — `your_id` on
`syncplay_group_state`, `host_id`, the `member_id` rebroadcast on
play/pause/seek — is **derived from the authenticated connection**, never
from the `member_id` a client claims (SPEC §9; the server overwrites claims
before rebroadcast, §9 item 3). The library's local identity decisions
compare the **constructor** `memberId` against exactly those stamped ids —
`isHost()` (`group.host_id === memberId`) and the command echo suppressions
(`msg.member_id === memberId`) — so the constructor id and the server-stamped
id MUST be the same identity. What that identity is, per carrier:

| Carrier | Stamped identity | Source of truth |
|---|---|---|
| Direct `:8097` (WS + REST) | the authenticated **user id** (JWT subject) | server `SyncPlayManager.php:2081`/`:2140` (`your_id = $memberId`, the connection-derived user), `SyncPlayController.php:170`/`:264` (S289: "identity is the authenticated JWT subject ONLY"), rebroadcast stamps `:1198-1202`/`:1254-1258`/`:1305-1310` — server tree @ `735dba9b` |
| Hub relay `:8804` | a hub-generated **per-connection uuid** | hub `SyncPlayRelayWorker.php:989` (`$clientId = Ids::uuidV4()` — the old `generateClientId()` helper is gone from the hub tree; SPEC §9.2), echoed as `your_id` at `:2523-2527` — hub tree @ `9338ca09` |

On `:8097` you know the id **before** dialing — your login/auth store holds
it; pass it to the constructor and assert `yourId === memberId` in `onState`.
On `:8804` the uuid is unknowable before the first `group_state`: adopt it
from `onState`'s `yourId` through `client.adoptServerIdentity(yourId)` — the
S-syncplay-03 seam, the first-class path for what consumers previously
hand-rolled as a rebuild-the-client workaround (or gate host UX on
`group.host_id === yourId`) — until adopted, `isHost()` and echo suppression
are inert on that carrier. This is the mobile wrapper's law: `your_id` is
"authoritative for host comparisons", the pre-join id is "only a placeholder
claim" (phlix-mobile-client `src/syncplay/SyncPlayService.ts`, audit H4).

**Mismatch is not hypothetical.** mobile shipped a fabricated
`memberId: 'mobile_*'` and every true host's controls went permanently inert
(the dead-host bug) while each host command echoed back as a foreign one and
double-applied. The ctor id is **not** immutable — but the library never
adopts on its own initiative (silently rewriting on first sight would mask
the ghost-identity class instead of naming it): `onIdentityMismatch` NAMES
every contradicting stamp, and `adoptServerIdentity` is the consumer's
enforcement hand (SPEC §9.2's consumer-adopts-it path). The ghost-identity
class stays the consumer's assertion to make, and the reason this example
sources `memberId` from the auth layer instead of inventing one. An adoption
survives `onDisconnect()` — identity is not transport history — while a hub
re-dial stamps a NEW per-connection uuid, surfacing as a fresh
`onIdentityMismatch`; re-adopting is the consumer's decision again.

### Models and seams (`@phlix/syncplay` ↔ `@phlix/contracts`)

The identity table above settles ids. Three more surfaces are modeled differently
on purpose by the two packages, and each has exactly one authoritative side —
know which before you write a comparison against either model (phlix-syncplay-053):

| Surface | `@phlix/syncplay` (this lib) | `@phlix/contracts` | Authoritative where |
|---|---|---|---|
| `playback_state` | **closed** four-name union (`PlaybackState`, `src/messages.ts:115`); inbound garbage folds to `'stopped'` (`playbackState()`, `src/client.ts:2729-2733`, M-SYNCPLAY-19) | **open** union: named set plus a `(string & {})` fallback (`SyncPlayPlaybackState`, `src/SyncPlay.ts:102`) — an unknown value survives typing | the LIB for anything decoded off its socket: `onState` consumers see exactly the four; CONTRACTS for REST/snapshot readers that must not crash on a future fifth state |
| `members` | **array** model (`SyncPlayGroup.members: SyncPlayMember[]`, `src/messages.ts:173`) — `normalizeMembers` folds the wire dict into it, tolerating the array spelling on re-fed frames (S416) | **dictionary** keyed by member id (`SyncPlayMembersDict`, `src/SyncPlay.ts:61`) — mirrors `GroupState::getState()` | the WIRE is the dict (SPEC §4.1); code reading raw frames uses contracts' shape, code driving `SyncPlayClient` uses the array — never `Array.isArray` a live frame's `members` |
| queue-item optionality | `media_info` / `added_at` / `added_by` optional (`src/messages.ts:308-312`) | same per-carrier optionality on the dict side | SPEC §4.1's per-carrier item law: `:8097` stamps `added_at`/`added_by` on every item, the `:8804` hub relay OMITS them (absent, never zeroed) — do not assume them on a hub-relayed queue |

**Error-code seam (phlix-syncplay-054).** `phlix-hub` emits its own `hub.*`
category codes (e.g. `hub.protocol_unsupported`, `SyncPlayRelayWorker.php:1749-1753`
via `sendCanonicalError()` `:2229-2235`, hub tree @ `9338ca09`) as ordinary
`syncplay_error` frames on the same `:8804` socket, and they are OUTSIDE
`SyncPlayErrorCode` (the contracts union covers the server's legacy + dotted-twin
families, `src/errors.ts:1490`). `onError`'s `_code` is wire-typed `string`, so a
hub-category code reaches consumers VERBATIM; the `'UNKNOWN'` sentinel is only the
both-fields-absent arm (`client.ts:3201-3206`), not a fold hub codes pass through.
Consumer switches over the union MUST therefore carry a default arm.

### Command repeat policy

A TV remote key held on a seek bar emits **10–30 repeat events/s**, and every
playback command is a broadcast: for each accepted
`syncplay_playback_play` / `_pause` / `_seek` the server runs TWO legs — a
`broadcastToGroup(..., [$memberId])` fan-out that EXCLUDES the originating
member, plus (PLAY only) a direct-to-sender confirm of the identical frame
(phlix-server `SyncPlayManager.php` play `:1198-1208`, pause `:1254-1258`,
seek `:1305-1310` @ `735dba9b`; SPEC §4.2 "Echo shapes"). The server absorbs none of
this rate: its only WebSocket limiter guards the CONNECT handshake (30 conns /
60 s, `RateLimitProfiles::WS_CONNECT`), `JoinPasswordThrottle` guards wrong group
passwords, and `queue_limit_exceeded` caps media-QUEUE depth — none of them
throttle command repeat. The law for senders is therefore: **commands are
per-intent, not per-key-event.** How that is met per sender:

- **`sendSeek` — the library coalesces it for you (default on).** A leading +
  trailing throttle windowed by the `seekThrottleMs` constructor option
  (default 250 ms): the first call of a burst dispatches **synchronously**
  (single-press UX is byte-identical to the raw path, so every existing call
  pattern keeps working), repeats inside the window merge **latest-wins**
  (an intermediate seek target is meaningless — only the last position
  matters), and the last position reaches the wire within one window of
  release **unless a drop law cancels it** (S-sp-031): an accepted
  `group_state` whose position has reached or passed the pending target
  supersedes it (the room is already there — the flush would drag it back),
  and a flush that fires more than one window plus 2 s of timer grace after
  the last merge is dropped as stale (a background-tab clamp or device
  suspend that held the flush until the viewer moved on is exactly the
  ghost-seek this kills). Both drops are silent — no `onFrameDropped` fires,
  because no frame ever existed to drop; the next key press is a fresh
  leading edge. A held remote costs the group at most 4 seek frames/s instead of
  10–30 full player seeks. Escape hatch: `seekThrottleMs: 0` restores raw
  per-call dispatch — the seek coalescer is this library's ONLY owned timer,
  and off-mode owns none (and never coalesces, so neither drop law has a
  pending target to convict). `leaveGroup()` / `onDisconnect()` cancel a
  not-yet-flushed trailing seek: you never seek a group you just left.
- **`sendPlay` / `sendPause` — per-intent, consumer-side.** Dispatch stays
  synchronous and un-shaped: each is a state EDGE and latest-wins merging
  would be semantically wrong (it can lose a legitimate pause behind a
  repeat). If your input layer can key-repeat play/pause, gate the repeat
  before calling (a trailing debounce, e.g. the S519 pattern `phlix-ui` uses
  for its own controls).
- **`reportPosition` — cadence is consumer-owned; seconds-scale is sane.**
  The server's S446 out-of-sync nudge judges staleness of exactly these
  reports (server verdict `SyncPlayManager.php:1563-1565`, nudge send `:1587`
  @ `a63dc0db`), so flooding them mis-signals as
  surely as long silence does. Remember background-tab timer clamping:
  resume your interval on visibility change.

### Chat and queue (M-SYNCPLAY-11)

- **Render chat from `onChat` only — never also locally on `sendChat`.**
  Both producers fan chat out **including the sender** (phlix-server
  `SyncPlayManager.php:1347-1350` broadcast via `broadcastToGroup`'s default
  `$excludeIds = []` :1986 — server tree @ `a63dc0db`; hub
  `SyncPlayRelayWorker.php:2402-2405` omits the exclusion @ `30012378`), so
  your own message arrives back as a frame. The library
  deliberately does not suppress that echo: suppression would key on the
  ctor-vs-stamped identity gap SPEC §9 documents as unreconciled.
  `onChat` carries `(memberId, memberName, message, timestampMs)` — the
  broadcast's producer bytes (`member_id`/`member_name`/`message`,
  `SyncPlayManager.php:1347-1350` @ `a63dc0db`; the envelope `timestamp` is authoritative
  **ms** on both carriers, S417), and `undefined` for the timestamp only on
  hand-built frames. Note the producers drop blank messages **in silence**
  (server `SyncPlayManager.php:1338-1340` @ `a63dc0db`, hub
  `SyncPlayRelayWorker.php:2398-2400` @ `30012378`) — no error, no echo — so gate empty
  sends yourself.
- **Typing is the exception that proves the law:** its fan-out EXCLUDES the
  sender (server `[$memberId]` `SyncPlayManager.php:1401-1404` @ `a63dc0db`, hub
  `SyncPlayRelayWorker.php:2432-2435` @ `30012378`), so your own indicator never
  comes back to your `onMemberTyping`.
- **`onQueueChanged` is the only live queue signal.** An accepted
  `syncplay_playback_queue` broadcast replaces the queue wholesale and the
  server does NOT re-broadcast `group_state` after it
  (`SyncPlayManager.php:1295-1297` @ `a63dc0db` — the `publishSnapshot()` at
  :1302 is an internal HTTP-worker snapshot). The library delivers the normalized items
  (per-carrier item law, SPEC §4: hub items lack `added_*` — absent, never
  zeroed), **folds them into `getGroup().queue`**, and does not re-fire
  `onState`. A cleared queue arrives as `[]`, distinct from a frame that
  carried no array (dropped whole). Refusals (`syncplay.queue_limit_exceeded`,
  `NOT_HOST`) come through `onError`, never here.

### Computing `password_hash`

You hash the group password **client-side** and pass the digest to
`createGroup` / `joinGroup` as `password_hash`. The recipe is fixed by
[`SPEC.md` §8.2](./SPEC.md): **unsalted SHA-256** of the password's **UTF-8**
bytes, encoded as **64 lowercase hex characters**. This library refuses
anything that is not `^[0-9a-f]{64}$` before sending, so always emit lowercase
hex; an uppercase or base64 digest is rejected. It is
a replayable weak group gate, never an identity (SPEC §8.2).

```ts
// Browser / any runtime with Web Crypto
async function passwordHash(password: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Node
import { createHash } from 'node:crypto';
const passwordHashNode = (password: string): string =>
  createHash('sha256').update(password, 'utf8').digest('hex');
```

### Reconnect recovery

This library owns **no socket and no periodic timers** — your transport opens,
closes, and reconnects the WebSocket. When the socket drops, call
`client.onDisconnect()`
*before* reconnecting. It resets the time-sync samples + drift, forgets the
current group, and drops the outstanding ping so a late pong from the dead
connection cannot seed a bogus sample (then fires the optional `onDisconnect`
callback for your UI). It does NOT reconnect or re-join.

The required ordering (also in [`SPEC.md` §10](./SPEC.md#10-reconnect--resume-recovery)):

```
socket close → client.onDisconnect() → reconnect → joinGroup(...) → resume pingTime()
```

**Backoff is your transport's job** (this lib schedules no periodic timers —
the one owned-timer exception is the `sendSeek` coalescing flush, see "Command
repeat policy"). Recommended
recipe — exponential backoff with full jitter on a **bounded ladder**: at
most `MAX_ATTEMPTS` rungs, and once the ladder saturates the steady-state
ceiling is one dial per `MAX_MS` window (jittered) — a day-long outage costs
a trickle, never an unbounded battery/thermal retry storm (finding
syncplay-039). Reset on a clean open.
The recipe is **consumer-side** code: its `Math.random()` sits outside the
module-scope purity claim above (which binds this library's `src/`, never your
transport), and SPEC §10.3 defers to this snippet as the estate recipe. The
load-bearing lines are the ordering ones — `client.onDisconnect()` before every
reschedule and `attempt = 0` only on a clean open (SPEC §10.1/§10.2). The
**ping loop resumes in `ws.onopen`, after `joinGroup()`** — SPEC §10.2's final
step: `onDisconnect()` dropped the outstanding round (§10.1 item 3), so the §5
window must be rebuilt over the new path, and stopping the loop in the drop
handler keeps dead-socket ticks off a client that cannot answer them.
`startPinger()` ships that loop — hand it your own `{ schedule, cancel }` pair
(the seam owns no timer, so §10's promise holds) and its FIRST round runs
synchronously inside the call, so the resume rebuilds the window with no timer
wait. The other load-bearing duty is **single-fire**: transports commonly raise `error` and
*then* `close` for one failure, and the two handlers must count that drop
**once** (the per-socket guard below), while every reschedule and every clean
open **cancels the pending timer** — otherwise one blip arms two dials and the
backoff ladder doubles per storm. (Verified against real browser WebSocket and
`ws` behavior; an unguarded `onclose` + `onerror` pair calls
`client.onDisconnect()` twice per drop.)

**The dial itself must be bounded and reaped** (finding syncplay-015): a
SYN-blackhole — host up, port silently dropping — fires neither `open` nor
`close`/`error`, so an unwatchdog'd `connect()` never reaches
`scheduleReconnect()` and the client sits in limbo forever; and a prior
limbo'd socket left uncleaned, if its dial later succeeds against a
hub-relay, joins as a duplicate member. The recipe arms a `DIAL_TIMEOUT_MS`
watchdog that force-closes an unopened dial and runs the drop path itself
(some runtimes never raise `close` for a close-during-connect), and every
`connect()` first silences and closes any prior socket still on hand.

```ts
const BASE_MS = 1000;         // first retry delay
const MAX_MS = 30_000;        // ladder ceiling AND steady-state dial window
const MAX_ATTEMPTS = 10;      // ladder rungs; past these, retry at the ceiling
const DIAL_TIMEOUT_MS = 10_000; // dial watchdog bound (syncplay-015)
let attempt = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let pinger: PingerHandle | null = null;       // startPinger's stop handle while the loop runs
let ws: WebSocket | null = null;              // current socket — the next dial reaps a limbo'd one

function scheduleReconnect() {
  if (timer !== null) clearTimeout(timer);    // one pending dial at a time
  const expo = Math.min(MAX_MS, BASE_MS * 2 ** Math.min(attempt, MAX_ATTEMPTS));
  const delay = Math.random() * expo;        // full jitter (consumer-side — see purity note above)
  attempt += 1;                              // ladder saturates at MAX_MS — steady-state ceiling
  timer = setTimeout(connect, delay);
}

function connect() {
  // Reap any prior socket still limbo'd BEFORE dialing (syncplay-015): detach
  // its handlers so a late open/close on the zombie cannot double-fire the
  // drop path or join as a duplicate member, then close it.
  if (ws !== null) {
    ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
    try { ws.close(); } catch { /* already dead — nothing to reap */ }
  }
  // Carrier on every dial, reconnects included (SPEC §8.4):
  ws = new WebSocket(URL, ['bearer', token]);
  const socket = ws;
  let opened = false;
  let dropped = false;                        // this socket's drop is counted once
  const onDrop = () => {
    if (dropped) return;                      // error→close is ONE drop
    dropped = true;
    clearTimeout(watchdog);                   // dial answered by failure — retire the watchdog
    if (pinger !== null) { pinger.stop(); pinger = null; } // no ticks against a dead socket
    client.onDisconnect();                    // reset client state FIRST
    scheduleReconnect();
  };
  // Dial watchdog: a blackholed dial fires neither open nor close, so bound
  // it. On expiry force the close AND run the drop path directly — some
  // runtimes never raise `close` for a close-during-connect (syncplay-015).
  const watchdog = setTimeout(() => {
    if (opened || dropped) return;
    try { socket.close(); } catch { /* already dead */ }
    onDrop();
  }, DIAL_TIMEOUT_MS);
  socket.onmessage = (e) => client.handleIncoming(e.data);
  socket.onopen = () => {
    opened = true;
    clearTimeout(watchdog);                   // dial answered — retire the watchdog
    if (timer !== null) clearTimeout(timer);  // this dial won — retire its fallback
    attempt = 0;                              // reset backoff on success
    client.joinGroup(savedGroupId, savedPasswordHash);
    // THE PING LOOP RESUMES HERE — in onopen, after joinGroup (SPEC §10.2):
    pinger = startPinger({
      ping: () => client.pingTime(),
      now: () => Date.now(),
      schedule: (cb, ms) => setTimeout(cb, ms), // YOUR scheduler — the seam owns no timer
      cancel: (t) => clearTimeout(t),
    }); // first round ran synchronously — window rebuilding already
  };
  socket.onclose = onDrop;
  socket.onerror = onDrop;
}
```

**What the loop tells you when the peer goes quiet** (S-sp-013, finding
syncplay-014): a half-open transport emits neither FIN nor error, so the
socket above never drops and `onDrop` never runs — yet every `pingTime()`
round ages out of the §10.1 slot unanswered. The library now converts that
silence into a signal: `onSyncDegraded(streak, 'unanswered_ping')` fires
**once** when 2 consecutive rounds age out with no pong (the first aged
round is ordinary loss and stays silent — the aging escape itself is
unchanged law), and the streak resets when a pong answers the outstanding
round, when a sample is accepted, or on `onDisconnect()`. A consumer that
prefers polling to subscribing reads `client.getTimeSync().getSampleAgeMs()`
— the polling escape hatch: ms since the last ACCEPTED sample, `null` when
the window never filled. Compare it against your own freshness bound (the
library deliberately ships no default — the server's `TimeSync.php` has no
freshness bound either) and `reset()` + re-ping when you exceed it.

### Lower-level pieces

```ts
import {
  SYNCPLAY_MESSAGE_TYPES, // the 19 canonical types as an `as const` name→string MAP ({ GROUP_CREATE: 'syncplay_group_create', … })
  ALL_MESSAGE_TYPES,      // the same 19 as a runtime-frozen (Object.freeze) readonly array
  PROTOCOL_VERSION,       // 1
  encodeMessage,          // (type, payload, now) -> flat RAW JSON object
  serializeMessage,       // (RAW object) -> wire JSON string (server-shaped envelope)
  decodeMessage,          // (raw) -> flat RawMessage | UnknownFrame | null (unwraps Tizen envelope)
  isValidMessageType,     // (type) -> true for exactly the 19 canonical strings
  TimeSync,               // NTP offset/latency/stability/drift
  startPinger,            // ({schedule, cancel, ping, now, intervalMs?}) -> PingerHandle — the §10.1-lawed ping loop on YOUR timers (finding phlix-syncplay-004)
  PING_INTERVAL_MS,       // 30000 — the recommended startPinger cadence, ms
  timePingAllowed,        // (outstanding, nowMs) -> boolean — the §10.1 single-flight ping law as ONE pure predicate, shared by pingTime() and startPinger()
} from '@phlix/syncplay';
```

`TimeSync`'s tuning constants ship too: `OFFSET_SAMPLE_COUNT` (5),
`MAX_ACCEPTABLE_RTT` (ms), `STABILITY_VARIANCE_THRESHOLD`,
`DRIFT_CORRECTION_FACTOR`, `DRIFT_RATE_MIN`/`DRIFT_RATE_MAX`; instances expose
`getSampleAgeMs()` (ms since
the last accepted sample, `null` with none).

Types for the two `group_state` shapes are exported too: `SyncPlayGroupWire` /
`SyncPlayMembersWire` (the frame as received — `members` is a dict keyed by
member id) and `SyncPlayGroup` (the normalized model with `members: SyncPlayMember[]`).

## Time sync

`TimeSync` implements the **SPEC §5 estimator math** — and that claim is
scoped to §5, not to a byte-for-byte mirror of the shipped `TimeSync.php`. §5's
worked-example vector table and its prose are the authority (the `AGG-ODD`
rows show the integer-halving is mechanical: a port that divides `rtt` by 2
without truncating reports `103` where the table pins `104`), and
`test/dialectSsot.test.ts` reproduces this port against every standalone §5
vector and every aggregate window. Three server-side forms are ruled-against
divergences the server still carries until the phlix-server wave lands them:
the offset SIGN (the server's `+ (int)$oneWayLatency` twin was ruled flipped by
`S-syncplay-01` and routed to that wave), the weighted-mean DIVISOR (the
server's legacy `max(1, $weightSum)` crush is ruled a defect; this port
divides by the real weight sum), and the aggregate's rounding (`Math.round`
here vs the server's toward-zero int cast — §5 requires whole-ms output but
names no round-vs-trunc rule; disclosed divergence). None of it can disagree
on the wire: ping/pong carry raw `t1`/`t2` only and each side runs its own
local estimator (SPEC §5).

```
rtt    = t4 - t1 - (t3 - t2)      // server pong has no t3 → pass t3 = t2
oneWay = trunc(rtt / 2)           // integer-ms law — `Math.trunc` in addSample
offset = t2 - t1 - oneWay         // classical NTP θ (S-syncplay-01 ruling) —
                                  // ADD to local time to get server time
```

Offset is a low-RTT-weighted mean over the last 5 samples; sync is "stable" when
≥5 samples and the population variance of recent offsets is < 50 (unit ms² —
variance of ms; mirrors the server's unit-less 50); drift is a **window slope** —
offset change per second across the recent samples (first to last), scaled by
factor 0.1 and recomputed fresh on each call (no smoothing carry from the
previous rate).

> **Units — every value above is MILLISECONDS unless named otherwise.** SPEC
> §4's UNIT LAW is the single authority for the wire's time units; this is the
> time-sync-local restatement at the point of use. The injected `now()` must
> return epoch **ms** (`Date.now()` scale — a seconds clock breaks the drift
> math, which presumes ms); the quad timestamps `t1..t4`, `rtt`, each
> per-sample `offset`, `getOffset()`, `getLatency()`, `getSynchronizedTime()`,
> playhead positions and durations (`sendPlay`/`sendPause`/`sendSeek` args,
> `reportPosition`, `onPlaybackCommand.position`, `getAdjustedPosition()` in
> and out), the envelope `timestamp`, `onChat`'s `timestampMs`,
> `getSampleAgeMs()`, `seekThrottleMs`, and the S446 nudge's `drift_ms` /
> `tolerance_ms` / `cooldown_ms` are all **ms**. `t1`/`t4` are additionally
> INTEGER ms — a fractional `now()` is truncated there, because the server
> int-casts the `client_time` it echoes and a fractional stamp could never
> match its own echo (SPEC §5, integer-ms quad). The named seconds values:
> each sample's stored `timestamp` is `now() / 1000` — the deliberate units
> bridge that makes drift's `timeDelta` **seconds**, matching the server's
> per-second `microtime(true)` scale; the roster/lifecycle stamps
> `joined_at` / `created_at` / `last_activity_at` / `added_at` are **UNIX
> SECONDS on every carrier by design**; and `server_time` — the protocol's
> only MIXED field — is UNIX SECONDS whenever the `:8097` server stamps it
> itself (the `playback_sync` group echo and S446 nudge unicast, the
> `time_sync` advisory reply, and the play/pause/seek echo FALLBACK; a
> sender-supplied ms stamp is echoed verbatim) but ALWAYS ms on the `:8804`
> hub relay, and ms on BOTH carriers for `time_pong`. The library resolves
> the mix at parse per §4's delivery policy: the playback arms'
> server-stamped seconds `server_time` is normalized to ms
> (`serverTimeToMs`, `src/client.ts`) so `serverTime` as delivered is always
> ms, while the `time_sync` advisory's raw seconds stamp is delivered
> VERBATIM under its honest name — `serverTimeSec` in `onTimeSync` state —
> never normalized (SPEC §4.5). Finally: `pingTime()` has no wire cadence —
> pacing (the suggested ~10–30 s) is consumer-scheduled SECONDS, client law
> not wire shape, and a call with a ping outstanding is ignored (SPEC §10.1).

Two request seams, one carrier rule: `pingTime()` (above) drives THIS client's
estimator through ping/pong and is lawful on both carriers. `requestTimeSync()`
asks the server for the §4.5 sync-STATE advisory — a bare `syncplay_time_sync`
frame, answered by a unicast on `onTimeSync` — and is **`:8097`-only**: the hub
`:8804` relay tracks no server clock and answers it with
`hub.protocol_unsupported` ("use syncplay_time_ping", `phlix-hub`
`SyncPlayRelayWorker.php:1744`), a documented deferral, not a retryable
failure. Build hub-lane re-prime on `pingTime()`; keep `requestTimeSync()`
behind a carrier check.

One application law for `getAdjustedPosition()`: it advances the playhead
unconditionally from the last commanded position on the corrected clock. Call
it ONLY while the group's `playback_state` is playing — while paused, HOLD the
commanded position (the seek/playback frames carry it); interpolating past a
pause drifts the picture off the frame every peer honored.

Second law, floor-only: — advance, never rewind. A `serverTime` landing in the
future (clock skew, forged or reordered stamp) clamps to zero elapsed BEFORE
drift is applied, so the call holds the commanded position instead of pulling
the playhead backwards through the content (SPEC §5 negative-elapsed floor).

## Develop

```bash
npm install
npm run lint
npm run typecheck
npm run build       # ES + CJS + d.ts into dist/
npm run test:run    # vitest
```

## License

MIT
