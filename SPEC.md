# Phlix SyncPlay Wire Protocol — Canonical Specification

This document is the single source of truth for the Phlix SyncPlay protocol, so
that every client (mobile / windows / tizen JS, Roku/BrightScript) and the PHP
server can be checked against ONE spec.

The authoritative implementation is the PHP server:

- `phlix-server/src/Session/SyncPlay/Messages.php` — message types + payloads
- `phlix-server/src/Session/SyncPlay/TimeSync.php` — NTP time-sync math
- `phlix-server/src/Session/SyncPlay/SyncPlayManager.php` — dispatch + emitted shapes

`@phlix/syncplay` is the canonical JS port of that protocol.

> **Document revision:** 2026-12-24 — wire era `@phlix/syncplay` v0.1.6. This
> stamp is rotated with every normative edit to this document (per §1 item 6's
> era-pin discipline), so a consumer can answer "which spec revision does my
> build conform to?" without git archaeology.

---

## Contents

1. [Canonical decisions (read these first)](#1-canonical-decisions-read-these-first)
2. [Framing](#2-framing)
3. [Message types (all 19)](#3-message-types-all-19)
4. [Message payloads (exact wire fields)](#4-message-payloads-exact-wire-fields) — subsections `4.1`–`4.6`
5. [NTP time synchronization (mirrors `TimeSync.php`)](#5-ntp-time-synchronization-mirrors-timesyncphp)
6. [Member-event handling (what the server ACTUALLY does)](#6-member-event-handling-what-the-server-actually-does)
7. [Normalized client divergences](#7-normalized-client-divergences) — subsection `7.1`
8. [Security model](#8-security-model) — subsections `8.1`–`8.5`
9. [Server-derived identity contract](#9-server-derived-identity-contract-member_id--host_id) — subsections `9.1`–`9.3`
10. [Reconnect & resume recovery](#10-reconnect--resume-recovery) — subsections `10.1`–`10.3`

---

## 1. Canonical decisions (read these first)

1. **Message-type prefix is `syncplay_` with an UNDERSCORE.**
   e.g. `syncplay_group_create`. Roku's `syncplay.` (dot) prefix is WRONG.

2. **Transport is WebSocket.** Roku's HTTP-POST approach is non-conformant —
   SyncPlay is a bidirectional, server-pushed protocol.

3. **Framing is a FLAT JSON object** (see §2). The Tizen client's
   `{ type, data, timestamp }` wrapper (payload nested under `data`) is
   **deprecated** — the server reads top-level fields and ignores `data`.

4. **`protocol_version` is `1`** and is included on every message.

5. **The server is the source of truth.** Clients MUST follow the shapes the
   server actually emits, not invent their own (see §7 divergences).

6. **Server/hub coordinates are era-pinned snapshots.** Line numbers cited
   for `phlix-server` / `phlix-hub` drift with every server commit; an
   `@ <sha>` stamp at a cite cluster names the exact tree it was verified
   against. **Class and method names are the durable anchors** — trust
   those, and re-verify a bare line number against your checkout before
   acting on it.

7. **Keyword discipline.** Uppercase `MUST`, `MUST NOT`, `SHOULD`, and `MAY`
   carry their RFC 2119 meanings and are normative for consumers of this
   contract; lowercase "must/should/may" is descriptive prose (server
   behavior or a stated possibility) and imposes no client requirement.

---

## 2. Framing

Every message — inbound or outbound — is a single flat JSON object:

```json
{
  "type": "syncplay_<name>",
  "protocol_version": 1,
  "timestamp": 1700000000000,
  "...": "payload fields at the top level"
}
```

- `type` — one of the 19 types in §3.
- `protocol_version` — always `1`. A sender stamps it on every frame it writes
  (the `@phlix/syncplay` encoder and both live producers do); what a RECEIVER
  does with a value other than `1` is carrier-specific — see the version law
  below.
- `timestamp` — sender wall-clock at send time, in **milliseconds**. Optional
  on inbound; always present on outbound from `@phlix/syncplay`.
- All payload fields are spread at the **top level** (NOT nested under `data`).

> **`protocol_version` receive law (observed; era `phlix-server` @ `735dba9b`;
> S-sp-004 re-measure of the `98d7f691` block — the server's arms rotated at
> SRV-46 + auth-053 since that stamp and the prose had not followed.
> RE-MEASURED 2026-12-24 for finding phlix-server-auth-070 against
> `phlix-server` @ `4c5bd6a0`: the arms are identical at that tip — the
> `isset`-keyed guard is `MessageHandler.php:191-205`, refusing on
> `!is_int || < 1 || > PROTOCOL_VERSION` and answering at `:199-202`, ahead of
> any data-unwrap — so the shipped posture described below stands unchanged and
> this section needs no rewrite, only the stamp.)**
> A receiver MUST NOT act on a frame whose `protocol_version` it does not
> understand, and MUST say so where the carrier has an error channel. The two
> live carriers do this differently today, and both behaviors are shipped truth:
>
> - **Server `:8097`.** An inbound frame whose decoded root carries a
>   `protocol_version` the server cannot serve — a value that is not an integer,
>   an integer BELOW `1`, or an integer greater than
>   `Messages::PROTOCOL_VERSION` (`1`, `Messages.php:174`) — is answered
>   a `syncplay_error` with `error_code` `PROTOCOL_VERSION_MISMATCH` and is
>   NEVER dispatched (`MessageHandler.php:191-205`, `isset` + `is_int` + `< 1`
>   + `> PROTOCOL_VERSION` guard; the refusal code is a `legacy` member of the
>   frozen contracts registry, so this lane mints nothing). Two cures moved
>   this arm since it was first observed: auth-053 runs it on the DECODED ROOT
>   before any data-unwrap, so it binds BOTH the flat canonical envelope and
>   the deprecated `{type,data}` envelope, and SRV-46 added the `>= 1` floor,
>   so `0` and negative stamps are as unsupported as future versions — the
>   stale pre-1 integer this section used to accept is refused today. Only an
>   ABSENT `protocol_version` falls through to the deprecated / no-version lane
>   and is accepted (the arm is `isset`-keyed, so a JSON `null` stamp is
>   invisible to it on this carrier). The socket SURVIVES the refusal — only
>   that one frame is dropped, so a mixed-version peer keeps its other traffic.
> - **Hub relay `:8804`.** The relay's canonical dispatch keys on `type` alone
>   (`SyncPlayRelayWorker.php:1235-1296`, era `phlix-hub` @ `3c4723f4`; the
>   block's other three hub coordinates below were measured at that same tree
>   and re-rotated at the current tip `65a0bc9d` — const `:254`→`:260`, applied
>   `:1687`→`:1902`, error `:1269`→`:1479`); it stamps `CANONICAL_PROTOCOL_VERSION`
>   (`1`) on every OUTBOUND frame (`:260`, applied `:1902` @ `65a0bc9d`) but does NOT
>   value-validate an inbound `protocol_version` — there is no version gate on
>   that carrier today. The hub's `hub.protocol_unsupported` error (`:1479` @ `65a0bc9d`) is
>   the `syncplay_time_sync` STATUS-QUERY refusal (the relay holds no server
>   clock), NOT a protocol-version arm; do not read it as one.
>
> `@phlix/syncplay`'s own `decodeMessage` keys on `protocol_version` PRESENCE
> only — it is the deprecated-envelope unwrap heuristic (`framing.ts:134-143`,
> `!('protocol_version' in record)`) — and inspects the value not at all; the
> value check is a receiver/server behavior, not a codec behavior. A
> version-NEGOTIATION or "update required" handshake path is NOT part of the
> current wire on either carrier: it needs new producers across the stack and
> is deferred to the contracts wave (`R-SP-W2-01`), not ruled here.
>
> **Receiver-side mirror (LW-049) — value arm TIGHTENED by phlix-syncplay-034.**
> The library's `handleIncoming` mirrors the `:8097` value law on canonical
> frames (`src/client.ts:1940-1953`): a present `protocol_version` that is not
> an integer, or lies OUTSIDE `[1, PROTOCOL_VERSION]` (`1`, `src/messages.ts:75`)
> — so `0` and every negative stamp too — is refused through the existing
> `onFrameDropped('malformed')` machinery and never dispatched: no new wire
> vocabulary is minted, and the hub lane's gate-absence ("binds nobody on
> `:8804`") is no longer the library's excuse. The stale-integer tolerance this
> section used to claim ("absent or stale integer falls through accepted") is
> CLOSED: both live producers mint `1`, so a sub-1 stamp has no honest sender.
> Only an ABSENT key falls through accepted, and that is the one arm where the
> mirror is deliberately looser than nothing else on the estate: the legacy
> Tizen wrapper and older servers omit the key (SPY-S15). Two honest asymmetries
> remain against the server: the library refuses a present-but-non-numeric
> stamp (a JSON `null`/`"1"`) where the server's `isset`-keyed arm never sees a
> `null`, and it binds canonical `syncplay_*` frames only — foreign vocabulary
> still reaches `onUnknownFrame` untouched, while `decodeMessage` stays
> presence-keyed (the codec paragraph above is still true of it). A cross-client
> port written from the pre-034 prose would accept `protocol_version: 0` frames
> this library rejects; read the arms above, not the era of the narrative.

> **Units footnote — the §4 unit law, hub-relay detail site.** There is no
> hub-wide "everything is milliseconds" rule on `:8804`, and this footnote
> states no universal of its own — it restates §4's roster for this carrier,
> delegating every unit to that law. Per §4: the envelope `timestamp` is ms;
> `server_time` is ms **here**, because the hub never stamps a seconds
> `server_time` and the seconds side of §4's "Named exception" is `:8097`
> server-stamped arms only; the §4 family-(ii) roster/lifecycle stamps
> `joined_at`, `created_at`, `last_activity_at` and `added_at` are UNIX
> SECONDS **here too** — the hub's own docblock concurs
> (`phlix-hub/src/SyncPlay/SyncPlayRelayWorker.php:2119` @ `65a0bc9d`;
> `$now = time()` at `:2128`, emitted at `:2137`/`:2154`/`:2155`). The one unit stated as fact
> rather than delegated is outside §4's field scope: `pending_command` is the
> push/Alexa delivery lane, not one of §3's syncplay types, and its envelope's
> `issued_at` is **UNIX SECONDS** — deliberately, matching the DB `TIMESTAMP`
> it mirrors (the hub's own unit note:
> `phlix-hub/src/SyncPlay/PendingCommandDispatcher.php:117-119`, value written
> at `:132` via `time()`). Comparison scale: `issued_at` is already seconds —
> the same scale as a JWT `exp` claim (RFC 7519 seconds; the hub signs
> `time() + $ttl` in `src/Hub/EnrollmentJwtService.php:101-112`) and the §4
> (ii) roster stamps, so compare those directly; against an ms-scale stamp — a
> frame `timestamp`, or a hub `server_time` — multiply `issued_at` by 1000
> first. The exception is pinned so no consumer "fixes" it into drift. This
> footnote is a detail site for §4's named exceptions plus one
> out-of-§4-scope delivery-metadata note, not a second authority.

`@phlix/syncplay` `encodeMessage(type, payload, now)` produces this object;
`decodeMessage(raw)` parses it and, for backward compatibility only, unwraps the
deprecated `{ type, data, timestamp }` Tizen envelope into the flat form.

Terminology: the wire object for a synced session is a **group** —
`syncplay_group_*` types, `group_id`/`group_name` fields (§3, §4). The hub's
legacy bare-room dialect on `:8804` (§8.4) calls the same object a **room**;
this document uses *room* only where it names that hub dialect.

---

## 3. Message types (all 19)

Mirrors `Messages::TYPE_*` exactly. Served by the server's `:8097` socket
and — since phlix-hub `cc1e128` (owner decision #14) — by the hub `:8804`
relay's room lane as well; §8.4 states the hub's dialect latch and the
documented per-surface deviations.

| Constant        | Wire string                | Direction        |
|-----------------|----------------------------|------------------|
| GROUP_CREATE    | `syncplay_group_create`    | client → server  |
| GROUP_JOIN      | `syncplay_group_join`      | client → server  |
| GROUP_LEAVE     | `syncplay_group_leave`     | client → server  |
| GROUP_STATE     | `syncplay_group_state`     | server → client  |
| GROUP_LIST      | `syncplay_group_list`      | both             |
| PLAYBACK_PLAY   | `syncplay_playback_play`   | both             |
| PLAYBACK_PAUSE  | `syncplay_playback_pause`  | both             |
| PLAYBACK_SEEK   | `syncplay_playback_seek`   | both             |
| PLAYBACK_QUEUE  | `syncplay_playback_queue`  | both             |
| PLAYBACK_SYNC   | `syncplay_playback_sync`   | both             |
| CHAT            | `syncplay_chat`            | both             |
| TYPING          | `syncplay_typing`          | both             |
| HOST_TRANSFER   | `syncplay_host_transfer`   | client → server  |
| HOST_ELECT      | `syncplay_host_elect`      | server → client  |
| TIME_PING       | `syncplay_time_ping`       | client → server  |
| TIME_PONG       | `syncplay_time_pong`       | server → client  |
| TIME_SYNC       | `syncplay_time_sync`       | both             |
| ERROR           | `syncplay_error`           | server → client  |
| INFO            | `syncplay_info`            | server → client  |

> **The `time_sync` request seam (`:8097` only).** The `both` on this row is
> load-bearing for this library: `SyncPlayClient.requestTimeSync()` ships the
> member's request — a BARE frame, no `group_id`/`member_id` (identity is
> server-derived, S289, and the §4.5 reply block names the field set the
> request buys) — and the unicast reply documented in §4.5 arrives through
> the same class's `handleTimeSync` → `onTimeSync`. Carrier gating: the
> `:8097` server registers the inbound handler (`phlix-server`
> `SyncPlayManager::handleTimeSync()`,
> `src/Session/SyncPlay/SyncPlayManager.php:1907`, emit `:1931` @ `735dba9b`);
> the hub `:8804` relay tracks no server clock and answers the request
> LOUDLY with `hub.protocol_unsupported` ("use syncplay_time_ping",
> `phlix-hub` `src/SyncPlay/SyncPlayRelayWorker.php:1744-1752` @ `7b47cac9`)
> — a documented deferral, not a retryable failure. The seam is therefore
> `:8097`-only guidance: on the hub lane `syncplay_time_ping` remains the
> only time-sync request a client can ship.

---

## 4. Message payloads (exact wire fields)

All field names are **snake_case**.

> **§4 UNIT LAW — the single authority on wire time units.** Positions and
> durations are **milliseconds** on both carriers, as is the envelope
> `timestamp` (§2). Two families of wall-clock stamps depart from that, and
> this text is where both are ruled: (i) `server_time`, the protocol's only
> MIXED-unit field, carries the per-carrier named exception stated below and
> referenced by every mention-site in this section; (ii) the roster/lifecycle
> stamps `joined_at`, `created_at`, `last_activity_at` and `added_at` are
> **UNIX SECONDS on every carrier by design** — a stable per-field unit, not a
> per-carrier quirk (server `GroupState.php:305-306`/`:464`/`:955` `time()`
> @ `262f01d3`; hub `SyncPlayRelayWorker.php:2119` @ `65a0bc9d` states the
> same law) — and each names its
> unit inline at its field line. No other section states a unit law: the §2
> units footnote and the §8.4 carrier table are detail sites for these
> exceptions and defer to this text.
>
> **Named exception — `server_time` in UNIX SECONDS (`:8097` only).** The
> `:8097` server stamps `time()` (SECONDS) on every `server_time` it WRITES:
> the `playback_sync` group echo and the S446 nudge unicast
> (`phlix-server/src/Session/SyncPlay/SyncPlayManager.php` `handlePlaybackSync()`,
> echo `:1636-1643`, nudge `:1694-1711` @ `262f01d3`), the `time_sync` advisory reply
> (`handleTimeSync()` `:1792-1800`), and the play/pause/seek echo FALLBACK
> (`:1150` / `:1202` / `:1249` `?? time()`) — a sender-supplied ms stamp is
> echoed verbatim, so even one frame type can carry either scale depending on
> the sender. Outside those arms the field is ms: the `:8804` hub relay NEVER
> emits a seconds `server_time` (it stamps `nowMs()` and passes a sender's ms
> stamp through untouched), and `time_pong`'s `server_time` is ms on BOTH
> carriers (server `TimeSync::processPing()` `(int)(microtime(true) * 1000)`).
> The exception covers the `:8097` server-stamped arms above and nothing else.
>
> **Same-instant law (echoed position + `server_time`).** A frame that echoes
> a playhead MUST stamp `server_time` at the same instant the `position`
> travelling with it was read: ONE reference tick, both fields. The `:8804`
> hub satisfies the law by construction — its canonical `playback_sync` echo
> reads `nowMs()` once and drives BOTH the advanced position and the stamp
> from that single value (`phlix-hub/src/SyncPlay/SyncPlayRelayWorker.php`
> `handleCanonicalPlaybackSync()` `:2467-2477` @ `b7ad2a3e`). The `:8097`
> server does NOT: the anchor-advance cure made the echo's position share one
> ms reference tick (`phlix-server/src/Session/SyncPlay/SyncPlayManager.php`
> `:1619`/`:1628` @ `262f01d3`), but the stamp beside it is still the older
> seconds read (`:1615` `$serverTime = time()`; nudge leg `:1690`/`:1700` @
> `262f01d3`), so every `:8097` group echo and S446 nudge today carries a
> position that leads its stamp by up to one second. A producer MUST satisfy
> the law one of two ways: stamp the same ms tick the position was advanced
> to (the hub's one-tick form — the only lawful form for an ms carrier), or
> keep a seconds stamp and FLOOR the position consistently with it (quantize
> the advanced position into the second the stamp names). A carrier that must
> expose both scales MUST name the ms one with the `_ms` suffix (§4.5's
> `time_sync` snapshot convention) — never an unmarked dual. The named
> `:8097` deviation is OPEN: the emission fix is a phlix-server producer
> change, outside this document's surface; until it ships, `:8097` echoes
> breach this law by ≤1s and §5's advance law inherits the error, with the
> consumer duty stated there. The `?? time()` echo-fallback arms in the
> exception above ride this same law whenever the server stamps them; a
> sender-supplied ms stamp echoed verbatim is the SENDER's pair to keep
> same-instant.
>
> **Delivery policy — what `@phlix/syncplay` consumers see.** Playhead-bearing
> frames are normalized to ms AT PARSE: `SyncPlayClient.serverTimeToMs`
> (`src/client.ts`, epoch-magnitude rule) is applied by `handlePlayback`,
> `handleSeek` and `handlePlaybackSync`, so `onPlaybackCommand` and
> `onPlaybackSync` receive milliseconds whichever carrier stamped. Magnitudes
> outside the **consumer-bound trust window (LW-050)** are not believed:
> `serverTimeOrNow` accepts only `≥ 1e12` (epoch ms) and `[1e9, 4e9)` (epoch
> seconds, 2001-09 → 2096-11); any other finite stamp — a monotonic-uptime
> `9e11` the raw magnitude rule would fold to `9e14` — takes the same honest
> clock-estimate fallback an absent stamp already gets. `serverTimeToMs`
> itself keeps its pure heuristic; the bound lives at the single consumer
> boundary. The ONE
> deliberate verbatim arm is the `time_sync` advisory: `handleTimeSync`
> surfaces its seconds stamp UNCONVERTED as the unit-named `serverTimeSec`,
> because that snapshot's siblings are `_ms`-named and it is read per-field
> (see the §4 `time_sync` block below). A consumer that needs ms there
> multiplies by 1000 itself.
>
> **Clamping law.** Playhead numbers this library hands consumers are bounded
> when a cached duration exists: `SyncPlayClient.positionOrDrop`
> (`src/client.ts`) drops non-finite or negative positions and clamps
> beyond-duration ones to the last-known POSITIVE duration cached per media
> id (the S-sp-034 `clampDuration` cache — NOT the raw
> `group.current_media_duration`, so a one-shot `duration: 0` fold no longer
> disarms the clamp). A frame whose string `current_media_id` names a
> foreign media is not clamped by another item's duration; a missing or
> non-string claim makes no claim and keeps the cached clamp. (The field's
> "useful for clamping" note in §4.1 is now enforced, not advisory.)
> The as-of reference for a `group_state` position remains unstamped — that
> half is §10.2's join catch-up clause, an OPEN decision.
>
> **State-fold alignment (LW-042).** The `group_state` fold applies the same
> bounds to `playback_position` with CLAMPS instead of drops: floor at 0,
> ceiling at the per-media `clampDuration` cache AFTER its fold-time update
> (S-sp-034): a positive fold duration re-keys the cache to the fold's media
> id, and a zero/unknown duration keeps it only while the media id is
> unchanged and drops it when the id changes or the fold switches rooms (no
> stale ceiling crosses either boundary). No positive duration cached for
> this fold's media id → the ratified fallback 0 stays; no ceiling is
> invented. Commands
> drop because a malformed command frame has no honest producer; the state
> fold clamps because §10.2's adoption law feeds the folded value verbatim to
> every player — a clamped entry position is honest UX where a dropped state
> would freeze the whole room.
>
> **Grouped-delivery law (LW-044).** `syncplay_playback_play`,
> `syncplay_playback_pause`, `syncplay_playback_seek`, `syncplay_playback_sync`
> and `syncplay_playback_queue` are room-scoped fan-out whose frames carry no
> group the receiver must not already have — the echo shapes above omit
> `group_id`, membership is implicit in the broadcast. A client with no group
> refuses them whole through `onFrameDropped('malformed')`: post-leave
> in-flight delivery is unattributable, and applying it (or defaulting its
> identity to empty) mints state for a room the client is not in. Named
> exceptions with honest ungrouped producers stay live: `error`,
> `time_sync`/`time_pong`, `group_list`, `chat`, `typing`, `host_elect`, and
> INFO message-frames; a join-announcement INFO names nobody until the
> receiver has a group (its message half still rides).
>
> **Boolean-flag law (finding phlix-syncplay-049, S-sp-026).** The wire's two
> boolean claims — `playback_sync`'s `is_playing` and `typing`'s `is_typing` —
> ride ONE receive law in `@phlix/syncplay` (`SyncPlayClient.flagOrReject`,
> `src/client.ts`): an ABSENT key makes no claim and takes the handler's
> documented default, but a PRESENT non-boolean is a malformed frame and the
> WHOLE frame is refused through `onFrameDropped('malformed')` — never folded
> to a default. One file used to hold two laws for that one coercion, and the
> asymmetry was load-bearing: `false` on `is_playing` means PAUSED, so the old
> permissive fold turned a truncated or forged flag into a destructive
> room-wide pause, while the identical value on `is_typing` silently cleared an
> indicator. Both live producers stamp strict booleans on every emit path (the
> group echo and the directed nudge frame read `is_playing` from authoritative
> group state; the typing writers emit `true`/`false` only — §4.2, §4.3), so no
> conformant frame is refused: this is contract-visible only to non-conformant
> carriers (patch/minor, consumers re-pin). `group_list` rows are the
> deliberate exception — display summaries whose `false` default is not
> destructive keep the per-field read-as-false fold.
>
> **Known limits — no frame dedupe field.** No wire type carries a frame id,
> sequence number, or any other per-frame dedupe field: a receiver cannot
> positively identify a re-sent frame from the frame itself. The only
> wire-side defenses are the envelope-`timestamp` ordering law (§10.1's
> opportunistic monotonic-stamp guard — `syncplay_group_state` only, keyed
> on the stamp; a byte-identical replay of the NEWEST fold still ADOPTS,
> because equality is not staleness) and the consumer-side chat echo
> reconciliation tuple (§4.3, dedupe by `(member_id, message, timestamp)`)
> — neither generalizes to every frame. Idempotent state folds make
> duplicate adoption safe; announce-style callbacks do not — a duplicate is
> indistinguishable from a fresh event unless the client compares the
> frame's claim against cached state. `@phlix/syncplay` applies exactly that
> comparison to `host_elect`: `handleHostElect` (src/client.ts) announces
> `onHostChanged` only when the elected id differs from the cached
> `group.host_id`, so a same-host replay is a whole no-op (S-syncplay-41,
> finding phlix-syncplay-052); the roster-eviction branch and the ungrouped
> named exception (LW-047) keep their fire. A true wire-level frame-dedupe
> field would be a contract addition — not made here.

### 4.1 Group management

`syncplay_group_create` (client → server)
```
group_name: string
member_id?: string         (defaults to the connection id server-side)
member_name?: string       (defaults to "Host")
password_hash?: string     (unsalted SHA-256 hex of the password)
password?: string          (DEPRECATED legacy plaintext arm — see note below)
```

`syncplay_group_join` (client → server)
```
group_id: string
member_id?: string
member_name?: string
password_hash?: string
password?: string          (DEPRECATED legacy plaintext arm — see note below)
```

> **DEPRECATED second accepted input — legacy plaintext `password`.** The
> server's group gate parses a second, pre-spec field: when `password_hash`
> is absent, a plaintext `password` is accepted and hashed **server-side**
> (`phlix-server/src/Session/SyncPlay/SyncPlayManager.php:2157-2178`,
> `groupPasswordGate()` — called for create at `:1779` and join at `:1832`;
> @ `bc3b9b33`).
> `password_hash` wins when both are present; a present-but-malformed
> `password_hash` is refused, never coerced. The plain-HTTP REST boundary
> (`SyncPlayController::createGroup` `:158`/`:164` and `joinGroup` `:252`/`:262`,
> `src/Server/Http/Controllers/` @ `bc3b9b33`)
> still accepts **only** plaintext `password` in its body, which is why the
> arm survives. **New clients MUST NOT send `password` on the WebSocket** —
> send `password_hash` (unsalted SHA-256 hex) exclusively; the plaintext arm
> exists solely so pre-spec callers keep working and is estate debt for a
> future REST carrier migration. See §8.2 for why either field is a weak
> group gate, never identity.

> **Hex-case law — the canonical form is lowercase (053).** `password_hash`
> is canonically 64 **lowercase** hex characters, `/^([0-9a-f]{64})$/` —
> exactly the domain of the server's `GroupState::isCanonicalPasswordHash()`
> (`phlix-server/src/Session/SyncPlay/GroupState.php:365-368` @ `262f01d3`),
> and the form the store keeps: `hash('sha256')` emits lowercase and
> `verifyPasswordHash` compares verbatim. **Clients MUST supply
> `password_hash` lowercase** — a producer whose digest printer emits
> uppercase MUST lowercase it before calling. The server's wire gate is
> case-lenient: `groupPasswordGate()` folds the presented digest with
> `strtolower()` before its canonical check
> (`phlix-server/src/Session/SyncPlay/SyncPlayManager.php:2336-2354`
> @ `262f01d3`), so mixed case is normalized server-side, never rejected —
> that leniency is NOT wire freedom. This library goes further and enforces
> the canonical form locally: `SyncPlayClient.parsePasswordHash`
> (`src/client.ts`) refuses every non-lowercase value at the call boundary,
> a fail-fast deliberately stricter than the server — the library never
> ships a value it had to normalize to admit.

`syncplay_group_leave` (client → server)
```
group_id: string
member_id: string
```

`syncplay_group_state` (server → client) — **nested**, the historical trap
```
group: {                            (verbatim GroupState::getState())
  group_id: string                  (NOT `id` — that's a members-only field)
  group_name: string                (NOT `name`)
  member_count: number
  members: {                        (a DICT keyed by member id — NOT an array;
    <member_id>: {                    the entry key equals the value's `id`)
      id: string, name: string,
      is_host: boolean, joined_at: number (unix seconds)
    }, ...
  }
  host_id: string | null
  current_media_id: string | null
  current_media_duration: number    (ms; useful for clamping positions)
  playback_position: number
  playback_state: "playing" | "paused" | "buffering" | "stopped"
  queue: [ { media_id, media_info, added_at, added_by }, ... ]
                                          (item fields per-carrier — see note)
  created_at: number                    (UNIX seconds — both carriers)
  last_activity_at: number              (UNIX seconds — both carriers)
}
your_id?: string           (the recipient's own member id)
```
> The server emits the full group under `group` and the recipient id under
> `your_id`. It does NOT flatten group fields onto the envelope. The group
> identity uses `group_id` / `group_name`; only the **members** use `id` / `name`
> — and members ride as a **dictionary keyed by member id** (the shape
> `GroupState::getState()` has emitted since the first SyncPlay commit). The
> library's `handleGroupState` normalizes that dict into its array model
> (`SyncPlayGroup.members: SyncPlayMember[]`), tolerating the array spelling
> for re-fed frames (S416). An array-only reader silently saw ZERO members on
> every live frame — the exact bug class this note exists to kill.
> `queue` item fields are **per-carrier**: the `:8097` server stamps every
> item with `added_at` (UNIX seconds) + `added_by` (host member id at enqueue
> time, nullable) — `GroupState.php` `addToQueue()` :952-957, nested at
> `getState()` :1122 (phlix-server @ `262f01d3`) — while the `:8804` hub relay
> narrows items to
> `media_id` + `media_info` (`SyncPlayRelayWorker.php` :2535-2543, emitted
> :2153/:2562; phlix-hub @ `65a0bc9d`); there those keys are ABSENT, never zeroed. The library
> delivers the array under `SyncPlayGroup.queue` exactly as the frame
> carried it (M-SYNCPLAY-06: `handleGroupState` used to drop the field).
> `has_password` is NOT emitted here — it appears only in the `listGroups()`
> summary, never on a `group_state` message. `playback_position` is what a
> joiner adopts as its starting point; it carries no as-of stamp — see §10.2's
> join catch-up clause.

> **`playback_state` emitter matrix (observed; era `phlix-server` @ `98d7f691`).**
> The union has four names, but the live producers only reach it through a few
> doors — worth recording so a consumer knows which states can actually appear
> and which are latent vocabulary. The only state MUTATOR a command reaches is
> `GroupState::updatePlayback()` (`GroupState.php:720-726`) @ `98d7f691`, and its two callers
> pass exactly two values: `handlePlaybackPlay` → `STATE_PLAYING`,
> `handlePlaybackPause` → `STATE_PAUSED`.
>
> | State | Has a live producer? | How it reaches the wire |
> |-------|----------------------|-------------------------|
> | `playing` | **yes** | `playback_play` command → `updatePlayback(STATE_PLAYING)` |
> | `paused` | **yes** | `playback_pause` command → `updatePlayback(STATE_PAUSED)` |
> | `stopped` | **only via media change / init** | the initial value (`:227` @ `98d7f691`), `setCurrentMedia()` sets it on every media switch or clear (`:702` @ `98d7f691`), and snapshot restore defaults to it (`:1197` @ `98d7f691`); NO command emits `stopped` and there is **no "media ended" producer** — at end-of-media `getAdvancedPlaybackPosition()` merely clamps position to the duration (`:661-665`) and holds, it does not transition the group to `stopped` or auto-advance the queue |
> | `buffering` | **no producer** | a declared constant (`:108`) and legal `updatePlayback` argument, but nothing on either carrier ever calls it — `buffering` cannot appear on a real frame today |
>
> Two lifecycle events the review named are therefore ABSENT from the wire, not
> merely undocumented: there is no media-end-of-item signal (auto-advance is not
> a server behavior — the next item plays only when a host sends a fresh
> `playback_play`/`playback_queue`), and there is no `group_disbanded` /
> "party closed" frame among §3's 19 types — a group going empty simply stops
> appearing in `syncplay_group_list` and its members' next frame gets
> `NOT_IN_GROUP`. Minting media-end and disband frames is NEW wire (new types +
> producers on server and hub and a tolerance story for every client) and is
> deferred to the contracts wave (`R-SP-W2-05`), not ruled here. Separately, the
> library's inbound-normalizer currently folds any unknown `playback_state` to
> `'stopped'` (`client.ts:2729-2733`, M-SYNCPLAY-19); whether it SHOULD instead
> hold last-known or surface a loud "unknown" is a consumer-facing value change
> (it changes what every consumer's `onState` sees) and is an OWNER design call,
> not a wire edit — it is left untouched by this document.

`syncplay_group_list` (client → server) — bare request, no fields.

`syncplay_group_list` (server → client reply) — **live-producer truth, both
carriers** (`:8097` `phlix-server` `SyncPlayManager.php` `handleGroupList`
reply send :1826-1828 + `groupSummary()` :1880-1889 @ `262f01d3`; `:8804` `phlix-hub`
`SyncPlayRelayWorker.php` `handleCanonicalGroupList` :2726-2750 @ `65a0bc9d`, whose row
literally mirrors the Server summary). Payload keys alongside the
`Messages::frame` envelope:
```
groups: [                          (array of summary rows — SIX keys, always all emitted)
  {
    id: string                     (the group id — NOT `group_id`)
    name: string                   (display name — NOT `group_name`)
    member_count: number           (integer)
    has_password: boolean          (real bool, always present; hub: always false —
                                    it gates by ownership scope, not passwords)
    current_media: string | null   (media id or null — NOT an "und" sentinel)
    is_playing: boolean
  }, ...
]
count: number                      (integer, === groups.length on both producers)
```
> This block exists because the reply row was NEVER documented here, and the
> library/README/test all drifted into an invented `{group_id, group_name,
> has_password}` row that matches no wire byte on either carrier — reading
> `groups[0].group_id` against a live reply yields nothing. `id`/`name` are the
> summary spelling (like the REST listing rows); the `group_id`/`group_name`
> spelling belongs ONLY to the nested `group_state.group` block above.

The server's `syncplay_group_list` reply is scoped per requester: groups the
requester is a member of, plus every group when the requester is an active
admin (MED-2 owner ruling 2026-10-02 — visibility is members-or-admin; joining
by known id + password is unaffected, the reply shape is unchanged). The same
ruling gates the REST reads `GET /api/v1/syncplay/groups` and
`GET /api/v1/syncplay/groups/{id}` (a non-member's read of a foreign group is
an existence-agnostic 404).

### 4.2 Playback control (play/pause/seek/queue host-only on the server, non-hosts get a `NOT_HOST` error; `syncplay_playback_sync` is the member-permitted state report — §9 item 2)

`syncplay_playback_play` / `syncplay_playback_pause`
```
group_id: string
member_id: string
position: number
server_time: number        (ms; the :8097 echo fallback is the §4 unit law's
                            named seconds exception; the library normalizes
                            echoes to ms — §4 delivery policy)
```

`syncplay_playback_seek`
```
group_id: string
member_id: string
from_position: number
to_position: number
server_time: number        (same §4 unit law as play/pause above)
```

> **Echo shapes (both directions, per type — the echo is NOT the sender's
> shape).** On `:8097` (verified `SyncPlayManager.php`
> `handlePlaybackPlay()` / `handlePlaybackPause()` / `handlePlaybackSeek()`
> @ `6437e318`): an accepted command re-broadcasts under the same type
> carrying `member_id` (the server-derived sender id — the claim is
> overwritten, §9 item 3), the positions (`position`, or
> `from_position`/`to_position` for seek) and `server_time` — the sender's own
> value echoed verbatim, or the `?? time()` seconds fallback (the §4 named
> exception). **The echo omits `group_id`** — membership is implicit in the
> fan-out, the chat law again. Fan-out EXCLUDES the sender for pause and seek;
> PLAY is the asymmetric one: the server unicasts the identical frame to the
> host as a self-confirmation and then broadcasts the same bytes to all OTHER
> members (the `@fires` docblock states this ordering). Consumers MUST parse
> echoes by (type, fields-present), never by reusing their outbound request
> shape; `@phlix/syncplay` relies on exactly these facts (§9.1 self-echo
> suppression, host-side PLAY confirmation).

`syncplay_playback_queue` (both directions — the shapes DIFFER)
```
client → server (host replaces the queue; Messages::playbackQueue,
               `Messages.php:502-511`-family factory shape):
group_id: string
queue: [ { media_id: string, media_info?: object }, ... ]

server → group (broadcast after the update is ACCEPTED):
queue: [ { media_id: string, media_info?: object,
           added_at?: number (unix s), added_by?: string | null }, ... ]
```
> Same queue array semantics as `group_state.group.queue`, same per-carrier
> item law (`:8097` `SyncPlayManager.php:1378-1380` @ `262f01d3` broadcasts
> `getPlaybackQueue()` — full four-field items stamped by `addToQueue()`
> (`GroupState.php:952-957`); the hub relay's broadcast
> `SyncPlayRelayWorker.php:2561-2563` @ `65a0bc9d` carries `media_id` + `media_info` only
> — narrowed at :2535-2543, `added_*` ABSENT, never zeroed). The BROADCAST
> carries NO `group_id`/`member_id` (the producers derive both server-side,
> S289); fan-out includes the sender on both carriers. Refusals are separate
> error frames (`syncplay.queue_limit_exceeded` `SyncPlayManager.php:1350-1369`
> / `NOT_HOST` :1293; hub :2505 @ `65a0bc9d` / :2543-2552) with the live queue UNTOUCHED —
> and there is no `group_state` re-broadcast after an accepted update
> (`publishSnapshot()` :1385 is an internal HTTP-worker snapshot), so this
> broadcast is the ONLY live queue-change signal. The library orchestrates
> it since M-SYNCPLAY-11: `onQueueChanged` fires with the normalized queue
> and the cached group is folded (former "carried-but-not-orchestrated /
> ignored by design" law retired; reading the queue off `onState` remains
> valid for the `group_state` copy).
>
> **`media_info` is an opaque host-supplied payload.** The server stores the
> enqueuer's object verbatim (`GroupState::addToQueue()` stamps `media_id`,
> `media_info`, `added_at`, `added_by` and nothing inside the info dict,
> @ `6437e318`) and neither carrier validates or decorates it — there is no
> minimum-key profile, not even `title`. Queue rows therefore diverge
> cross-client BY CONSTRUCTION unless consumers render defensively: tolerate
> any subset of keys, unknown extras, and per-item heterogeneity (each row
> carries whatever its enqueuer chose to send).

`syncplay_playback_sync` (periodic position broadcast)
```
group_id: string
member_id: string          (echo: HOST id — `SyncPlayManager.php:1637`; nudge frame:
                            the DRIFTING member's own id — :1695)
current_media_id: string|null  (:1639 echo, :1697 nudge; hub relay
                                 `SyncPlayRelayWorker.php:2474` — both @ tips `262f01d3`/`65a0bc9d`)
position: number
is_playing: boolean
server_time: number        (§4 named exception: UNIX seconds on :8097, ms on hub;
                            delivered as ms via serverTimeToMs — §4 delivery policy)
nudge?: {                  (S446 soft-desync correction — directed frames ONLY, see below)
  drift_ms: number,        (group position − reported position, ms; >0 = behind — :1691)
  direction: 'behind' | 'ahead',   (:1703)
  suggested_rate: number,  (1 ± 0.1 — `GroupState::NUDGE_RATE_STEP` `GroupState.php:179` @c904aa4d; :1704-1706)
  tolerance_ms: number,    (group position tolerance — default 2000, `GroupState.php:136` @c904aa4d; :1707)
  cooldown_ms: number      (`GroupState::NUDGE_COOLDOWN_MS` = 1000 — `GroupState.php:157` @c904aa4d; :1708)
}
```
> Broadcast to every group member including the originator — the server does not
> exclude the sender for this type (unlike play/pause/seek) and stamps the frame
> with the HOST id; see §9.1. That is the GROUP ECHO
> (`SyncPlayManager.php:1517-1524`, phlix-server @84e55800); it never carries
> `nudge`. The same frame type additionally serves the S446 out-of-sync
> reaction: when a member's ingested report falls outside the group tolerance
> (guard :1649-1650, cooldown slot claim :1681), the server UNICASTS that one
> member a second frame of this type carrying the `nudge` object above
> (`sendOutOfSyncNudge()` :1694-1711 @ `262f01d3`) — an additive payload on the existing
> type (S417 outbound rule), stamped with the recipient's own id, position
> and `is_playing` from the authoritative group state. The owner policy is
> "a rate-limited NUDGE — never a seek" (`GroupState.php:39`): a consumer
> applies `suggested_rate` as playRate instead of seeking. The library
> delivers it as the optional 5th argument of `onPlaybackSync`; on every
> frame that carried none — echo and hub alike — the argument is `undefined`,
> never a fabricated zero object. Directed means ADDRESSED: because the
> emitter stamps the frame with the recipient's own id, the receive boundary
> re-checks it (`client.ts` `handlePlaybackSync`, syncplay-005) — a `nudge`
> riding a frame whose `member_id` is not this client's is dropped whole
> (5th argument `undefined`, `onNudge` silent, the frame's state half still
> delivered and the frame NOT refused), so a carrier that mis-fans one
> directed frame cannot put every member in the room on a foreign member's
> rate correction.

> **Nudge exit-side law (observed; era `phlix-server` @ `98d7f691`).** The
> `nudge` object is the ENTIRE drift story on this wire today, and its
> absence is load-bearing in a way a consumer must understand:
>
> - **There is no rate RESET frame.** The server emits `suggested_rate` only as
>   `1 ± NUDGE_RATE_STEP` (`sendOutOfSyncNudge()` :1607-1609, `GroupState.php:179` @c904aa4d);
>   a value of exactly `1.0` has no producer. When a drifting member comes back
>   within tolerance, the server says NOTHING on the directed channel — the
>   out-of-sync guard (`handlePlaybackSync()` :1552, `!isMemberInSync`) simply
>   stops firing, and the member keeps receiving only the group echo, which
>   never carries `nudge` (§4.2 above). So "return to `1.0×`" is not a signal a
>   consumer is sent; the only observable is the *absence* of `nudge` on a
>   `playback_sync` it still receives. Whether that absence MUST reset the
>   applied rate is an OPEN consumer-convergence decision (`R-SP-W2-04`), not
>   ruled here.
> - **The reporter's own `is_playing` is never consulted.** The gate judges the
>   REPORTED POSITION against the group (`isMemberInSync`), nothing more; the
>   `is_playing` a member sends on its request is not part of the decision, and
>   the `is_playing` carried on the nudge frame is the GROUP's (`$group->isPlaying()`
>   :1602), not the recipient's. A member that is locally PAUSED but keeps
>   reporting an out-of-tolerance position IS therefore still nudged. A
>   "paused-exempt from drift correction" law does not exist on the wire and
>   would be a new rule (`R-SP-W2-04`).
> - **The suggested rate is guidance, never a command the wire enforces.** The
>   library clamps what it hands the consumer into the honest producer band
>   `[0.9, 1.1]` and drops anything outside it as fabricated
>   (`client.ts:2632-2637`, `nudgeRateOrUndefined`) — client-side hardening with
>   no wire meaning. A big-drift "seek IS allowed" band, and a fallback for a
>   consumer that cannot set `playbackRate` at all (the Roku class), are likewise
>   un-ruled and belong to `R-SP-W2-04`.

### 4.3 Chat

`syncplay_chat` (both directions — the shapes DIFFER; M-SYNCPLAY-11 cure of the
single-shape drift)
```
client → server (any member; Messages::chatMessage `Messages.php:578-588` @ `262f01d3`):
group_id: string
member_id: string          (SELF-ASSERTED — the server never reads it, S289:
                            `SyncPlayManager.php:1404` @ `262f01d3` derives the speaker from
                            the authenticated connection)
message: string

server → group (broadcast of the accepted message):
member_id: string          (AUTHENTICATED id — overwrites the claim)
member_name: string        (group member record, server fallback 'Unknown' :1422)
message: string
```
> The broadcast carries NO `group_id` key — membership is implicit in the
> fan-out. A blank/whitespace message is dropped IN SILENCE on both carriers
> (server :1424-1426 @ `262f01d3`, hub `SyncPlayRelayWorker.php:2592-2594` @ `65a0bc9d`): no error frame,
> no echo. Envelope `timestamp` is the authoritative send time in
> MILLISECONDS on both carriers (`Messages.php:938-941` microtime×1000; hub
> `canonicalFrame` `nowMs()` :1904 @ `65a0bc9d`) — the seconds-level payload duplicate was
> dropped at S417. Fan-out INCLUDES the sender on both carriers
> (`broadcastToGroup` default `$excludeIds = []`, `SyncPlayManager.php:2072` @ `262f01d3`,
> the chat call at :1433 passes none; hub :2596 @ `65a0bc9d` omits the exclusion): your own
> message comes back to you. The library delivers every chat frame — echo
> included — via `onChat(memberId, memberName, message, timestampMs)`; the
> outbound arm is `sendChat(message)`.
>
> **Chat is ephemeral, and the echo is the only receipt.** No carrier REPLAYS
> chat history to (re)joiners: the server retains the last 100 messages inside
> group state (`SyncPlayManager.php:1331` → `GroupState::addChatMessage`,
> `GroupState.php:986-1000`, snapshot-persisted at `:1105`/`:1200`; era
> `phlix-server` @ `98d7f691`, re-verified byte-identical at `8ebd9830`), but
> no frame ever delivers them — a joiner (or rejoiner) sees only messages sent
> after admission — an empty pane after joining or reconnecting is conformant
> behavior, not a bug. There is no message id and no delivery acknowledgement
> anywhere on this type: because the fan-out includes the sender, the sender's
> own echo is the SOLE receipt signal. An optimistic UI that renders on send
> MUST reconcile against the echo (dedupe by `(member_id, message,
> timestamp)`), and a message whose echo never arrives was refused or lost
> with no machine-readable outcome either way — stating that limit is all the
> contract can honestly offer without a new ack frame (wire addition: not
> made here).

`syncplay_typing` (both directions)
```
client → server (any member; Messages::chatTyping `Messages.php:604-614` @ `262f01d3`):
group_id: string
member_id: string          (self-asserted — ignored, S289 :1473-1474 @ `262f01d3`)
is_typing: boolean         (producers read `=== true` or legacy `'1'`:
                            server :1485 @ `262f01d3`, hub :2623-2625 @ `65a0bc9d`)

server → group (broadcast):
member_id: string          (authenticated id)
is_typing: boolean
```
> Unlike chat, the typing fan-out EXCLUDES the sender (server `[$memberId]`
> :1490 @ `262f01d3`, hub `$client->clientId` :2629 @ `65a0bc9d`) and guard misses are SILENT (no error
> frames for a transient indicator). Inbound is delivered by `onMemberTyping`;
> outbound is `sendTyping(isTyping)` since M-SYNCPLAY-11 (the inbound arm was
> already wired — the missing sender half made the indicator one-way).
>
> **Typing has no protocol-level cleanup floor.** The wire carries only
> explicit `is_typing` flips. A member whose socket drops mid-typing sends no
> `false`, and nothing fabricates one: neither carrier re-broadcasts a
> typing-off frame on departure, and `@phlix/syncplay` fires no
> `onMemberTyping(false)` when its roster diff removes the typer (verified:
> the leave path fires membership events only). Consumers MUST expire stale
> typing indicators locally — a few-second timer per typer, reset by each
> `true`, cleared on that member's departure — or bind the indicator to
> roster presence outright.

### 4.4 Host management

`syncplay_host_transfer` (client → server, voluntary)
```
group_id: string
current_host_id: string
new_host_id: string
```

`syncplay_host_elect` (server → client, automatic when host leaves)
```
group_id?: string         (legacy `Messages::hostElect` factory ONLY — the live
                           broadcasts on BOTH carriers omit it: `:8097`
                           `SyncPlayManager.php:941-945` @814369eb, hub relay
                           `SyncPlayRelayWorker.php:2073-2076` @f26eecad;
                           §1 item 6 governs the stamps)
elected_id: string | null
elected_by: string
```

> Moderation scope (catalog truth): the 19-type catalog carries NO kick, mute,
> password-rotate, or forced-rename frame. A host's remedies against a
> disruptive member are social (they leave) or destructive (the group empties).
> There is no server-side kick primitive to build against; machine-enforced
> moderation is out of v1 scope.

The `string | null` domain of `elected_id` has exactly three cases: a leave
that EMPTIES the group broadcasts nothing at all (the cleanup branch destroys
the group silently — phlix-server `SyncPlayManager.php:1008-1011` @ `262f01d3`); when members
remain, `GroupState::removeMember()` re-elects the oldest surviving member
before the broadcast reads `getHostId()`, so a LIVE election frame always
carries a non-null successor (`GroupState.php:482` `removeMember()`, re-election
call `:495`, `electNewHost()` def `:582`; broadcast builder
`SyncPlayManager.php:1014-1021`, `'elected_id'` `:1018` — all @ `262f01d3`; the
hub's leave path mirrors the oldest-present rule); and the null arm survives only in the DECLARED shape — §4.4's roster
above and the lib's `HostElectPayload` type (`elected_id: string | null`,
`src/messages.ts`) — not in any producer: the legacy `Messages::hostElect`
factory cannot even express it (its `string $electedId` parameter is
non-nullable) and has zero live call sites, so no current producer emits it on
either carrier. Consumers MUST treat `elected_id: null` as "no host — await
the next `group_state`", never as a roster mutation on its own, and MUST NOT
build UI on its expected frequency: today that frequency is zero.

### 4.5 Time sync (see §5)

`syncplay_time_ping` (client → server)
```
client_time: number        (t1: client send time, ms)
```

`syncplay_time_pong` (server → client)
```
client_time: number        (echoed t1)
server_time: number        (t2: server RECEIVE time, ms on BOTH carriers — explicitly
                            NOT the §4 seconds exception)
protocol_version: number
```
> There is **no** `server_receive_time` / t3 field. `server_time` IS the server
> receive time. The client MUST derive RTT from t1 and t4 only (it passes
> `t3 = t2` to the sample function).

`syncplay_time_sync` (server → client) — advisory sync-STATE snapshot. The §3
direction column reads `both` for this type: the inbound arm is a member's
request (the server registers a handler for it; the hub `:8804` refuses it —
§8.4), and what that request buys is exactly the frame documented here — a
**unicast reply** on the connection that sent it
(`phlix-server` `SyncPlayManager::handleTimeSync()`, emit at
`src/Session/SyncPlay/SyncPlayManager.php:1650-1658` @ `bc3b9b33`) — NOT a group broadcast
(the old one-line stub here predated the field audit). Units are mixed per
field — this is the §4 unit law's named exception in its `time_sync` arm:
`server_time` is UNIX **seconds** on `:8097`, the `_ms` fields are
milliseconds.

```
member_id: string          (server-derived requester identity — S289, payload member_id ignored)
group_id: string
server_time: number        (UNIX SECONDS via time() — NOT ms; the library
                            delivers it VERBATIM as `serverTimeSec`, never
                            normalized — §4 delivery policy)
offset_ms: number          (server TimeSync::getTimeOffset(), ms)
latency_ms: number         (server TimeSync::getEstimatedLatency(), ms)
drift_rate: number         (server drift factor, float ≈1.0)
is_stable: boolean         (server TimeSync::isSyncStable())
```
> There is **no** `client_time` field on this frame (the `client_time` name
> belongs to `time_ping`/`time_pong` only). On `:8804` the hub has no producer
> and refuses inbound use (see §8.4).

> **Advisory honesty (2026-11-27, `S-syncplay-09`, finding phlix-syncplay-009;
> CURRENCY-ROTATED 2026-12-23 by `S-sp-004`, finding phlix-syncplay-023, to
> `phlix-server` @ `735dba9b` — the "dead twice over" premise below was true at
> `262f01d3` and is superseded by S-server-auth-26; the consumer law it
> protects still stands. RE-VERIFIED 2026-12-24 for finding phlix-server-auth-027
> against `phlix-server` @ `4c5bd6a0`: every server-side coordinate below reads
> at the same line at that tip, so the numbers are unchanged and the era pin is
> not rotted.)**
> The server-side estimator these four fields read is now FED, but not by the
> path the original note described. `handleTimePing()`
> (`src/Session/SyncPlay/SyncPlayManager.php:1512-1518`) sends the byte-identical
> pong and then calls `observeClientClock()` (`:1551`), which records
> `apparentOffsetMs = t2 − t1` into the requesting member's own lazily-created
> `TimeSync` (`estimatorFor()`, `:1530`, `:1564`) and into the process-wide
> aggregate (`:1565`) via `TimeSync::recordClockObservation()`
> (`TimeSync.php:337`). The `time_sync` reply reads THAT per-member estimator
> (`handleTimeSync()`, `SyncPlayManager.php:1907`, `getStatus()` at `:1929`), so
> the values are real observations, not placeholders. What is still true of the
> original note: `processPong()` — the rtt-measuring NTP arm — has zero server
> callers (`TimeSync.php:206`, marked `@internal` reference-port material) and
> the pong still carries no `server_receive_time`/t3 (`Messages::timePong()`,
> `src/Session/SyncPlay/Messages.php:702-711`), so the estimator is fed
> observations whose rtt is PINNED 0.
>
> Consequences a consumer MUST read off that shape, field by field:
>
> - `offset_ms` is the mean of the member's recent apparent offsets
>   (`getTimeOffset()`, `TimeSync.php:351`; each observation's weight is
>   `1 / max(1, rtt)` = 1 at the pinned rtt 0) — a server-clock-minus-client-clock
>   view sampled at ping ARRIVAL, so it folds the client's one-way network delay
>   into the skew. It is the server's honest guess, not a synced-time authority.
> - `latency_ms` is 0 by contract on any estimator fed only server-side
>   observations (`getEstimatedLatency()`, `TimeSync.php:383` and its
>   honest-zero docblock): the server cannot measure the client's network path.
>   A consumer that reads this 0 as "the link is fast" is misreading a
>   deliberate zero as a measurement.
> - `drift_rate` is a real slope (`1.0 + DRIFT_CORRECTION_FACTOR × drift/1000`,
>   `DRIFT_CORRECTION_FACTOR = 0.1`, `TimeSync.php:73`/`:317`), computed from
>   those same latency-contaminated offsets and — per §7's clamp asymmetry —
>   never clamped server-side.
> - `is_stable` requires ≥ `OFFSET_SAMPLE_COUNT` (5) of that member's own
>   observations with recent variance < 50 ms² (`isSyncStable()`,
>   `TimeSync.php:413`).
>
> A member that has never sent a `time_ping` still gets the constructor-fresh
> empty-buffer answer: `offset_ms` 0, `latency_ms` 0, `drift_rate` 1.0,
> `is_stable` false (`TimeSync.php:351`/`:383`/`:413`, `getStatus()` `:552`).
>
> **Consumer law (unchanged, and the reason this note survives its own cure).**
> Consumers MUST NOT read those four bytes as server sync knowledge. They are
> one connection's arrival-instant observation with an invented rtt, sampled
> only while that member pings — not a measurement of the client's clock against
> the server's, and each client's own §5 ping/pong estimator remains THE
> measurement path: this library's `handleTimeSync()`
> (`src/client.ts:3603`, forward at `:3653-3661`) hands the validated frame to
> `onTimeSync` and never
> feeds it into its own `TimeSync`. The process-wide aggregate surfaces in the
> server-internal `getStats()` snapshot as `time_sync_status`
> (`SyncPlayManager.php:2411` @ `735dba9b`) — stats scaffolding, not a §4 wire
> frame. Whether the server should measure rtt for real (a t3/`server_receive_time`
> pong amendment) remains ROUTED to the `phlix-server` wave; this section
> documents shipped reality, not intent.

### 4.6 Informational

`syncplay_error` (server → client)
```
error_code: string         (the ONLY field live emitters set — Messages::error, `Messages.php:728-740` @ `262f01d3`)
code?: string              (RETIRED historical name — no live producer on either carrier; see below)
message: string
details?: object
```
> Clients MUST read `error_code` first, then fall back to `code`. The fallback
> is defensive tolerance for stale senders, not a second live channel: today
> the wire carries `error_code` on BOTH carriers. Every `:8097` error path
> funnels through `Messages::error`, and `SyncPlayManager::sendError`
> (`SyncPlayManager.php:2280-2283` @ `4c5bd6a0`; the `98d7f691`/`8ebd9830`
> pass read it at `:2025-2028`) is a pure delegate to it.
> The historical split in which `sendError` emitted a bare `code` is RETIRED —
> a consumer that consults only `error_code` sees every frame either carrier
> actually produces today.
>
> **Code vocabulary — registry SSOT, two families on the wire.** The dotted
> codes (`syncplay.*`, `hub.*`) are registry members: their values have exactly
> one source of truth, the `@phlix/contracts` error-codes registry — no repo
> mints a dotted code locally; additions cascade through contracts. Enumerated
> against the shipped `:8097` emitters (era `phlix-server` @ `4c5bd6a0`,
> registry era `phlix-contracts` @ `c834ef4`), the wire carries exactly these
> values, and nothing else:
>
> - **Dotted — the W2-promoted join/create/leave/queue family (all eight
>   registered members fire):** `syncplay.create_failed`
>   (`SyncPlayManager.php:2065`, `:2088`), `syncplay.join_failed` (`:2118`,
>   `:2157`-`:2169`), `syncplay.leave_failed` (`:2212`),
>   `syncplay.group_limit_reached` (`:765`), `syncplay.group_not_found`
>   (`:869`), `syncplay.invalid_password` (`:927`; the throttle arm re-wraps it
>   as `syncplay.join_failed` once the tally trips, `:2158`-`:2173` — §8.2),
>   `syncplay.group_full` (`:933`), `syncplay.queue_limit_exceeded` (`:1399`,
>   `:1415`). The specific twin is promoted only where the failure carries an
>   `error_code`; the coarse `syncplay.create_failed` / `syncplay.join_failed`
>   wrap stays the fallback.
> - **SCREAMING_SNAKE — the per-handler codes that predate the registry:**
>   `NOT_AUTHENTICATED` (connection-level gate `MessageHandler.php:179` plus
>   every server-derived-identity arm, e.g. `SyncPlayManager.php:1169`,
>   `:1912`), `NOT_IN_GROUP` (`:1177` and siblings), `NOT_HOST` (`:1182` and
>   siblings), `UNKNOWN_MESSAGE` (`:679`), `INVALID_NEW_HOST` (`:1657`),
>   `MEMBER_NOT_FOUND` (`:1662`), `SAME_HOST` (`:1667`), `HANDLER_ERROR`
>   (`MessageHandler.php:284` — the R17-03 fixed generic reply, logged cause
>   server-side, exception text never on the wire), and
>   `PROTOCOL_VERSION_MISMATCH` (`MessageHandler.php:200`, §2's version law).
>
> The registry's remaining SCREAMING members — `CREATE_FAILED`, `JOIN_FAILED`,
> `LEAVE_FAILED` — are **retired aliases**: they stay declared so a stale client
> can map them, but the R17-04/W2 twin-flip stopped emitting them
> (`SyncPlayManager.php:2086`, `:2178`, `:2209` — "no longer emitted; the dotted
> registry twin is the wire value", message prose byte-identical). A consumer
> MUST NOT expect any of the three from a current server. Consumers that
> localize error UI MUST localize BY CODE, never by the English `message`
> string — §8.3's display-string law covers `message` verbatim. **Known gap
> (documented, not mints):** the REST carriers answer join/create refusals with
> a bare `{error: string}` — no code at all — so a REST-side refusal has no
> machine-readable key today. This note enumerates the shipped two-family
> shape; it mints no values.

`syncplay_info` (server → client)
```
message: string
member_id?: string         (present when this INFO announces a member JOIN)
member_name?: string
data?: object
```

---

## 5. NTP time synchronization (mirrors `TimeSync.php`)

Constants:

| Constant                | Value  |
|-------------------------|--------|
| `PROTOCOL_VERSION`      | `1`    |
| `OFFSET_SAMPLE_COUNT`   | `5`    |
| `MAX_ACCEPTABLE_RTT`    | `1000` ms |
| stability variance      | `< 50` ms² |
| drift smoothing factor  | `0.1`  |

Per ping/pong round, with:

```
t1 = client send time   (client_time in the ping)
t2 = server receive time (server_time in the pong)
t3 = server response time (== t2; no separate field on the wire)
t4 = client receive time
```

compute:

```
rtt    = t4 - t1 - (t3 - t2)
oneWay = trunc(rtt / 2)
offset = t2 - t1 - oneWay        // classical NTP θ: add offset to local time → server time
```

**Offset sign ruling (2026-11-27, `S-syncplay-01`; findings phlix-syncplay-001,
phlix-syncplay-016).** `offset` is classical NTP θ:
`(t2 - t1 + t3 - t4) / 2`, which with `t3 == t2` is exactly
`t2 - t1 - rtt / 2`. The previously recorded `offset = t2 - t1 + oneWay`
was sign-inverted: it ADDS the round-trip delay to the true clock skew, so a
sample reads the real skew `S` plus `2 · oneWay` (for symmetric-path delay
`d`, `rtt = 2d`) — a one-sided lead that grows with RTT and makes samples at
different RTTs irreconcilable. The `trunc()` on `oneWay` (unified from the
`floor()` spelling this formula used to carry — equal on the accepted domain,
since `rtt >= 0` is the admission gate, and `trunc` is the name both shipped
ports use) matches both shipped ports' integer-ms law: this library `Math.trunc`s the quotient in
`addSample()` and the server `(int)`-casts it at its own compute site. The
trailing comment's LAW is unchanged and was always the intent: ADD the
offset to local time to obtain server time — only after this fix does the
formula actually deliver that. The phlix-server twin row
(`src/Session/SyncPlay/TimeSync.php:153`, `+ (int)$oneWayLatency`) and its
class docblock (`:26`, "offset = server_time - client_time + latency") were
ruled in the same estate release and the flip there is ROUTED to the
phlix-server wave — the shipped server carries the biased form until that
row lands. The port that already agreed with this ruling is the console:
`phlix-console-client/src/Api/SyncPlay/TimeSync.php:60` computes
`$serverTime - $t4 + $latency` with `$rtt = $t4 - $clientTime` and
`$latency = $rtt / 2`, which is `t2 - t1 - rtt / 2` — classical θ written
from the receive side. Divergence during the release window is SAFE for the
same reason the aggregation fix above is: the MEASURED offset
never crosses the wire — ping/pong carry raw `t1`/`t2` only. The `time_sync`
advisory does NAME an `offset_ms` field, but §4.5 (rotated by `S-sp-004`) records
what it actually carries on the shipped server: the server's own per-member
arrival-instant observation with rtt pinned to 0 — a different quantity from any
client's θ, and expressly non-authoritative consumer-wise. So no client's
published θ can diverge from another's over the wire: each side runs only its
local estimator, and the advisory is a server view, not a shared measurement.

**Clock contract.** The injected `now()` MUST return **epoch milliseconds**
(same scale as `Date.now()`). All quad timestamps (`t1`..`t4`), positions,
durations, `offset`, and `latency` are in milliseconds. The one seconds-scaled
value is each sample's stored `timestamp`, computed as `now() / 1000` solely so
the drift `timeDelta` matches the server's per-second `microtime(true)` scale.
That `/ 1000` is the units bridge and is correct only because `now()` is ms —
do not inject a seconds clock.

**Integer-ms quad.** `t1` (the ping's `client_time`) and `t4` are
**integer** milliseconds: a client whose `now()` is fractional MUST truncate
both (`Math.trunc`) before use. The server int-casts the `client_time` it
echoes on the pong, so a fractional `t1` could never equal its own echo and
every pong would be refused as a straggler. This aligns the client TO the
existing server/hub law; no wire shape changes.

- Reject the sample if `rtt < 0` or `rtt > MAX_ACCEPTABLE_RTT`. Both bounds
  now agree with the shipped server: `TimeSync.php::addOffsetSample()` @
  `262f01d3` (`:187`) rejects `rtt < 0 || rtt > MAX_ACCEPTABLE_RTT` on BOTH
  axes (the server's negative arm landed with `6437e318`, credited to
  "review minor asphp-1"). At `bc3b9b33` the server's guard bounded `rtt`
  above only — the previous sentence here recorded that era and is
  superseded. A negative round trip arises solely from a corrupt or forged
  echo, or a rewound local clock — never from an honest measurement —
  and a local estimator's law is to drop
  impossible samples, not average them in.
- Keep a rolling buffer of up to `2 * OFFSET_SAMPLE_COUNT` samples.
- **Offset** = weighted mean over the last `OFFSET_SAMPLE_COUNT` samples,
  weight `= 1 / max(1, rtt)` (favours low-RTT samples), i.e. exactly
  `sum(weight * offset) / sum(weight)` — the divisor is the REAL weight sum.
  Clamping that divisor to `≥ 1` (the server's legacy
  `max(1, $weightSum)` in `TimeSync.php::getTimeOffset()`) returns the raw
  weighted sum at realistic RTTs and crushes offsets toward zero — ruled a
  defect by the estate and cured here and in the mobile copy; the server's
  local estimator awaits its lockstep fix, which is safe because THIS
  aggregation never crosses the wire. What §4.5 (rotated by `S-sp-004`) records
  is that the server's live advisory arm now DOES aggregate — but on a feed
  whose samples all carry rtt 0, so every weight is exactly `1`, the divisor
  equals the sample count, and the clamp cannot bite: the `offset_ms` bytes the
  `time_sync` advisory carries are that pinned-rtt mean per §4.5, not this
  library's rtt-weighted θ, and §4.5 keeps them non-authoritative either way.
  Result rounded to whole ms.
- **Latency** = mean of `rtt / 2` over recent samples.
- **Stable** when `samples ≥ OFFSET_SAMPLE_COUNT` AND the **population**
  variance of the recent offsets (integer-ms samples; `sum((o - mean)²) / n`)
  is `< 50` — the threshold's unit is **ms²** (variance of ms), mirroring the
  server's unit-less `50`. The server docblock's "50ms" (`TimeSync.php:39`
  @ `bc3b9b33`) labels the root's unit onto the variance — a mislabel owed
  to the server vein, not a different threshold.
- **Drift** (window slope, recomputed fresh on each call — no smoothing carry):
  over the recent window,
  `driftRate = 1.0 + 0.1 * (offsetDelta / timeDelta) / 1000`, where `timeDelta`
  is in seconds (see the clock contract above). `1.0` = no drift. (Windows +
  Mobile omitted drift; it is restored here.) The result is then **clamped into
  `[0.99, 1.01]`** (`DRIFT_RATE_MIN` / `DRIFT_RATE_MAX`) so a noisy or forged
  offset sequence cannot drive the rate out of range — a rate `< 1.0` would let
  the adjusted position run backwards for a forward-elapsed interval. The clamp
  is client-side hardening and changes nothing on the wire.
- **Adjusted position (restated with the worked derivation — phlix-syncplay-051).**
  The shipped law is `position + (synchronizedNow - serverTime) * driftRate`,
  `synchronizedNow = now + offset` (`src/time-sync.ts`, `getAdjustedPosition`;
  the negative-elapsed floor below is part of the law). What each term corrects,
  derived: each sample's `theta` measures the clock skew `S(t) = serverTime(t) -
  clientTime(t)` at its own instant, and `offset` is the rtt-weighted mean of the
  recent window — skew evaluated at the window's weighted centroid `c̄`, not at
  `now`. So `synchronizedNow` is already drift-ACCUMULATED through `c̄`: the
  `[serverTime, c̄]` portion of the elapsed is corrected once by the offset
  itself. Multiplying the WHOLE elapsed by `driftRate` therefore re-applies the
  window slope across that already-corrected portion — the double-count the
  review named. Its magnitude is exactly
  `(driftRate - 1) * (c̄ - serverTime) = 0.1 * slope * (c̄ - serverTime)`
  `= 0.1 * (skew drift accumulated across the corrected interval)`. At the
  shipped cadence (`PING_INTERVAL_MS = 30000`, `OFFSET_SAMPLE_COUNT = 5` → the
  window spans at most 150 s) an honest crystal (tens of ms per hour of skew
  growth) puts `slope * 150 s` near 1 ms, so the double-counted term is ~0.1 ms;
  even the clamp extreme (`|driftRate - 1| = 0.01`, a clock running 1% off — no
  real client) bounds it at `0.01 * 150000 = 1500 ms` of raw elapsed, and that
  arm is the clamp's own failure domain, not cadence this formula ever sees.
  Reading, therefore: the formula is law with a NAMED, BOUND error term — the
  exact correction would scale only the stale tail (`now - c̄`), and scaling the
  whole elapsed double-counts the head by the sub-second amount derived above.
  The shipped code scales the whole elapsed and stays the shipped surface: the
  difference never crosses the wire and no acceptance vector in the table below
  exercises it. Zero behavior change; this restatement replaces the bare
  one-liner so the double-count is documented law, not an unspoken defect.
- **The advance law's input contract (same-instant).** The formula is honest
  only when `position` and `serverTime` describe the SAME instant — §4's
  same-instant law. `:8804` echoes satisfy it (one hub tick drives both
  fields); `:8097` echoes do NOT while that producer deviation stays open:
  the delivered stamp is `time()` normalized by `serverTimeToMs`
  (`src/client.ts`), which names the START of the second the position was
  read, so `synchronizedNow - serverTime` is an UPPER bound inflated by up
  to 999 ms per echo. Advancing on the raw delta over-advances by that
  sub-second band — the rubber-band the anchor-advance cure exists to
  remove. Consumers MUST treat a `:8097`-echoed advance as floor-uncertain
  to ±1s and bound any correction to the discontinuity the pair actually
  explains: a correction larger than the jump is not justified by the stamp.
  The library applies no advance on the delivery path — `onPlaybackSync`
  hands the normalized pair through, and `TimeSync.getAdjustedPosition`
  (`src/time-sync.ts`) documents the same-instant input it assumes. The
  durable cure is §4's producer-side fix, not a client-side fudge.
- **Sync-readiness for outbound stamps (MUST).** While zero TIME_PONG samples
  have been accepted, `getSynchronizedTime()` is the RAW local clock, and the
  outbound playback senders (`playback_play`, `playback_pause`,
  `playback_seek`, `playback_sync`) MUST omit the `server_time` key ENTIRELY —
  not `0`, not the frame's own `timestamp`. A raw-clock stamp anchors the whole
  room to an unverified skew; silence is safer, and absence is legal per §4.2's
  echo law (the server owns a missing stamp via its `?? time()` arm). Readiness
  is ONE accepted sample — deliberately not the isStable() law (`samples ≥
  OFFSET_SAMPLE_COUNT` with offset variance `< STABILITY_VARIANCE_THRESHOLD`);
  waiting for stability would stall every stamp through the buffer warm-up.
  (`SyncPlayClient.isSyncReady()`, `src/client.ts`.)
- **Negative-elapsed floor (MUST).** `getAdjustedPosition()` clamps
  `synchronizedNow - serverTime` to `>= 0` BEFORE applying `driftRate`. A
  `serverTime` landing in the future — host clock skew, a forged or reordered
  stamp — otherwise yields negative elapsed and the formula REWINDS the playhead
  through the content. The floor holds the commanded `position` exactly under
  any drift rate. This is the same defensive discipline as `getSampleAgeMs()`'s
  clamp-at-0 and the CONSOLIDATED m22 backward-step clamp; it does not weaken
  the advance law's "unconditional" wording above, which gates on playback
  STATE — a rewind was never a legitimate advance.
- **Freshness and degradation (client observability).** The window above has
  no expiry: after a sleep or a frozen timer tab the aggregates serve a hours-
  old window with full confidence. The library therefore exposes the inputs
  to that judgement without inventing a policy — `TimeSync.getSampleAgeMs()`
  (age of the newest sample against the injected clock; `null` when empty)
  and an `onSyncDegraded(consecutiveRejections)` event fired per REJECTED
  round that still matched its ping (a realistic outcome for high-RTT
  members against `MAX_ACCEPTABLE_RTT = 1000`), reset by any acceptance. The
  server's `TimeSync.php` has neither a freshness bound nor a reject
  counter, so this is client-side observability only — no wire meaning.
- **Pacing (the `startPinger` seam).** When a client may ping is §10.1's law;
  how often is a quality choice the wire never polices (§8.5: the server
  absorbs command frames at whatever rate arrives). The library now ships the
  whole loop so consumers stop re-deriving it — the mobile client had forked
  its own interval and its own in-flight guard (`phlix-syncplay-004`).
  `startPinger({ schedule, cancel, ping, now, intervalMs? })` takes a
  consumer-injected `{ schedule, cancel }` timer pair with opaque handles: the
  library owns no socket and no periodic timers, so §10's law stays literally
  true and tests drive a fake scheduler instead of wall-clock semantics. The
  shipped cadence is `PING_INTERVAL_MS = 30000`; every value is wire-compliant,
  the constant only states the recommendation. Each tick re-checks §10.1
  through `timePingAllowed(outstanding, nowMs)` — the ONE shared predicate
  `SyncPlayClient.pingTime()` itself calls — so a pinger round racing a manual
  ping cannot stack rounds or wedge the slot, and the backward-clock-step arm
  (a negative age re-pings) applies to both paths identically. The first tick
  runs synchronously (a resume rebuilds the window at once, §10.2); a refused
  tick still re-arms, so refusals never kill the cadence; `stop()` on the
  returned handle cancels the armed round exactly once and is idempotent.

**Worked-example vectors (`S-syncplay-13`; findings phlix-syncplay-015,
phlix-syncplay-056).** The table below is the normative acceptance vector set
for the math above. A port that claims §5 conformance MUST reproduce every
row: `rtt`/`one_way`/`theta` are the per-sample values of the formulas above;
`offset`/`latency`/`stable` are the AGGREGATE state once that row's sample is
in the window (for `AGG-*` multi-row vectors the aggregate columns are
asserted at the LAST row of the group; `-` means "no assertion at this row").
`accepted` is the admission rule's verdict. All timestamps are integer ms with
`t3 == t2` per the estate frame above. This library asserts the table
mechanically against `TimeSync` in `test/dialectSsot.test.ts` (leg 5); the
server `TimeSync.php` leg and the console leg carry the same rows as their own
acceptance vectors (routed to their waves).

| vector | seq | t1 | t2 | t3 | t4 | accepted | rtt | one_way | theta | offset | latency | stable |
|--------|-----|----|----|----|----|----------|-----|---------|-------|--------|---------|--------|
| - | - | 1000 | 1150 | 1150 | 1300 | yes | 300 | 150 | 0 | 0 | 150 | no |
| - | - | 1000 | 1120 | 1120 | 1221 | yes | 221 | 110 | 10 | 10 | 110 | no |
| - | - | 5000 | 4900 | 4900 | 5040 | yes | 40 | 20 | -120 | -120 | 20 | no |
| - | - | 2000 | 2100 | 2100 | 2000 | yes | 0 | 0 | 100 | 100 | 0 | no |
| - | - | 1000 | 1900 | 1900 | 2000 | yes | 1000 | 500 | 400 | 400 | 500 | no |
| - | - | 0 | 500 | 500 | 1001 | no | - | - | - | - | - | no |
| - | - | 1000 | 1100 | 1100 | 900 | no | - | - | - | - | - | no |
| - | - | 1000 | 1100 | 1300 | 1150 | no | - | - | - | - | - | no |
| AGG-CRUSH | 1 | 10000 | 10200 | 10200 | 10200 | yes | 200 | 100 | 100 | - | - | - |
| AGG-CRUSH | 2 | 11000 | 11160 | 11160 | 11100 | yes | 100 | 50 | 110 | - | - | - |
| AGG-CRUSH | 3 | 12000 | 12290 | 12290 | 12400 | yes | 400 | 200 | 90 | - | - | - |
| AGG-CRUSH | 4 | 13000 | 13130 | 13130 | 13050 | yes | 50 | 25 | 105 | - | - | - |
| AGG-CRUSH | 5 | 14000 | 14220 | 14220 | 14250 | yes | 250 | 125 | 95 | 104 | 100 | no |
| AGG-SLICE | 0 | 9000 | 19499 | 19499 | 10000 | yes | 1000 | 500 | 9999 | - | - | - |
| AGG-SLICE | 1 | 15000 | 15220 | 15220 | 15200 | yes | 200 | 100 | 120 | - | - | - |
| AGG-SLICE | 2 | 16000 | 16171 | 16171 | 16100 | yes | 100 | 50 | 121 | - | - | - |
| AGG-SLICE | 3 | 17000 | 17319 | 17319 | 17400 | yes | 400 | 200 | 119 | - | - | - |
| AGG-SLICE | 4 | 18000 | 18145 | 18145 | 18050 | yes | 50 | 25 | 120 | - | - | - |
| AGG-SLICE | 5 | 19000 | 19245 | 19245 | 19250 | yes | 250 | 125 | 120 | 120 | 100 | yes |
| AGG-ODD | 1 | 20000 | 20200 | 20200 | 20201 | yes | 201 | 100 | 100 | - | - | - |
| AGG-ODD | 2 | 21000 | 21159 | 21159 | 21099 | yes | 99 | 49 | 110 | - | - | - |
| AGG-ODD | 3 | 22000 | 22290 | 22290 | 22401 | yes | 401 | 200 | 90 | - | - | - |
| AGG-ODD | 4 | 23000 | 23130 | 23130 | 23051 | yes | 51 | 25 | 105 | - | - | - |
| AGG-ODD | 5 | 24000 | 24220 | 24220 | 24251 | yes | 251 | 125 | 95 | 104 | 100 | no |

Reading the aggregate rows. `AGG-CRUSH`: the five per-sample weights sum to
`0.0415`, and `4.305 / 0.0415 = 103.73...` rounds to `104` — under the server's
legacy `max(1, $weightSum)` divisor the same window returns `4`, so a port
reporting `4` here reproduces the ruled crush defect instead of this law. Its
offsets `[100, 110, 90, 105, 95]` give a population variance of exactly `50`,
which the `< 50` gate REJECTS — the stability boundary is strict, and this row
pins it. `AGG-SLICE` feeds a stale `theta = 9999` sample first (seq `0`) and
expects it dropped from the recent window: aggregating all six samples instead
of the last five would read the offset back near `353` and destroy stability.
`AGG-ODD` carries odd round-trip times on every row: the whole window is
designed so `trunc(rtt / 2)` is a genuine half-millisecond DOWN each sample,
making the weighted mean `103.74...` round to `104`; a port that divides by
2 without truncating lands on `103.24...` and reports `103` — the integer-halving
law is mechanical there, not decorative.
A port whose aggregates follow these rows agrees with §5 simultaneously on
sign, truncation, weights, the real divisor, rounding, the recent-window slice
and the strict boundary.

---

## 6. Member-event handling (what the server ACTUALLY does)

The server does **not** emit dedicated `member_joined` / `member_left` message
types. Instead:

- **Member JOIN** is announced via `syncplay_info` carrying `member_id` and
  `member_name` (SyncPlayManager::joinGroup → broadcastToGroup INFO). Clients
  detect a join by the presence of those fields on an INFO message.
- **Member LEAVE / host change**: when the host leaves, the server broadcasts
  `syncplay_host_elect` with the newly-elected `elected_id`. A plain leave by a
  non-host produces no dedicated event — and on the `:8097` carrier NO
  follow-up `syncplay_group_state` either: the server's WS `group_state`
  producers are the join/create acks (to the joiner) and the host-transfer
  path, so PEERS see a plain-leave roster change only when the next such frame
  happens to arrive. The hub relay `:8804` differs: membership churn
  rebroadcasts state on that carrier. The library diffs rosters between
  `group_state` frames to fire `onMemberLeft`/join detection, so on `:8097`
  that diff lags a plain leave. Whether `:8097` SHOULD broadcast a refreshed
  `group_state` on every leave is a server behavior decision (wire-visible;
  tracked for the cascade) — not ruled here.

Tizen's `syncplay_member_joined` / `syncplay_member_left` types are
**inventions** and are not part of the protocol.

---

## 7. Normalized client divergences

`@phlix/syncplay` exists to eliminate these:

- **Windows**: was missing 6 of 19 types (no `playback_queue`, `chat`,
  `typing`, `host_transfer`, `host_elect`, `time_sync`); had no drift; read
  `group_state` as **flat** fields (server nests under `group` + `your_id`);
  had a buggy RTT formula (`t4 - t1 - (t2 - t4)`); sent a non-protocol
  `syncplay_position_report`; used a fake non-SHA-256 `hashPassword`.
- **Tizen**: invented `syncplay_member_joined` / `syncplay_member_left`; wrapped
  all sends as `{ type, data, timestamp }` (server ignores `data`); used a fake
  password hash.
- **Roku** (BrightScript): used a `syncplay.` dot prefix and HTTP-POST instead
  of the underscore prefix over WebSocket.

The canonical decisions: underscore `syncplay_` prefix, flat RAW JSON framing,
`protocol_version = 1`, nested `group_state`, and member events via INFO /
HOST_ELECT (never dedicated member types).

> **Shorthand convention (declared once here, so §1 item 1 stays unbroken):**
> the divergence bullets above abbreviate names from the §3 catalog by
> dropping the `syncplay_` prefix (`chat` is `syncplay_chat`, `time_sync` is
> `syncplay_time_sync`, and likewise for every name in those lists). The
> abbreviations are prose shorthand only; the wire always carries the full
> underscore-prefixed names.

> **Server clamp asymmetry (finding phlix-syncplay-019):** the server's `TimeSync.php::updateDriftRate()` (`262f01d3`) computes the same no-carry window slope but applies no `[0.99, 1.01]` rate clamp — the clamp is client-side hardening this library layers on top (§5).

### 7.1 The console port (`phlix-console-client`) — a third estimator variant

`phlix-console-client/src/Api/SyncPlay/TimeSync.php` @ `9ef70cb` is the
estate's third NTP-style estimator (after the server's `TimeSync.php` and this
library). Its WIRE vocabulary is conformant — the `syncplay_*` type names it
sends match the §3 catalog (verified; finding phlix-syncplay-015) — so its
divergence is entirely in the LOCAL estimator: the same classical θ per sample,
different constants, aggregation, and admission rules. Per finding
phlix-syncplay-056 the inventory is recorded here; making the port conform,
and adding assertions against it, are ROUTED to a phlix-console-client wave —
this subsection is inventory, not new console obligations minted today.

| Aspect | Console port @ `9ef70cb` | §5 law (this library; ruled server target) |
|--------|--------------------------|--------------------------------------------|
| Per-sample θ | `:60` `serverTime - t4 + rtt / 2` — algebraically `t2 - t1 - rtt / 2`, classical θ, ALIGNED with the §5 sign ruling | `t2 - t1 - trunc(rtt / 2)` |
| RTT admission bounds | NONE — `processPong` admits any echo, negative or arbitrarily large | reject `rtt < 0 \|\| rtt > MAX_ACCEPTABLE_RTT` |
| One-way latency | float `$rtt / 2.0`, no integer-ms truncation | integer-ms quad; `one_way = trunc(rtt / 2)` |
| Window depth | `MAX_SAMPLES = 10` (`:21`); aggregates over the WHOLE window | buffer of up to `2 * OFFSET_SAMPLE_COUNT`; aggregates over the LAST `OFFSET_SAMPLE_COUNT` |
| Aggregation | median: sort, take index `intdiv(count, 2)` (upper-of-middle on even counts) for offset AND latency (`:131-140`) | weighted mean with `weight = 1 / max(1, rtt)` (offset); mean of `rtt / 2` (latency) |
| Stability floor | `MIN_SAMPLES_FOR_STABLE = 3` (`:24`) | `samples >= OFFSET_SAMPLE_COUNT` (5) |
| Stability threshold | `STABILITY_THRESHOLD = 100.0` over the whole window; the docblock labels the unit "in ms" (`:26-27`) — the root-unit labeling §5 already retires for the server | `< 50` ms², population variance of the RECENT integer-ms offsets |
| Drift correction | `applyDriftCorrection` (`:78-89`) mutates `offset` OUTSIDE the sample window and is silently OVERWRITTEN by the next `processPong → recalculate()` | drift is a clamped window-slope rate that drives position advance; it is never folded into `offset` |
| Freshness / degradation | none — no age accessor, no reject counter, no `time_sync` advisory emission | §5 client-observability law (`getSampleAgeMs`, `onSyncDegraded`) |

Consequence: a console member estimates the same skew per sample (θ agrees) but
aggregates differently (median-of-window vs weighted-mean-of-recent),
stabilizes sooner against a looser threshold, and never discards a corrupt or
rewound echo — so console-side position corrections can diverge from the other
estimators under high RTT or clock rewind. Recorded as observed divergence;
the estimator numbers never cross the wire (§5 ruling above), so no group can
observe the console's aggregates — only its local corrections.

---

## 8. Security model

`@phlix/syncplay` is a **transport-agnostic protocol codec and client-state
orchestrator**. It performs **no authentication and no authorization** and
**MUST NOT be relied on for either**. The library never opens a socket, never sees
credentials, and cannot verify who is on the other end of the wire. Every
security guarantee in SyncPlay is a **server responsibility**. The points below
enumerate what the server MUST enforce; the client merely mirrors the wire
shapes.

### 8.1 Authenticate the connection BEFORE any `syncplay_*` frame

The server MUST authenticate the WebSocket connection **before** it accepts or
acts on any `syncplay_*` frame. A connection that has not completed
authentication MUST NOT be allowed to create/join a group, issue playback
commands, or receive group broadcasts. Do not treat the first `syncplay_*`
message as implicitly authenticated.

Recommended: a server **nonce-challenge handshake** — the server issues a
single-use nonce, the client returns a signature/token bound to that nonce over
the connection, and only then is the connection promoted to "authenticated" and
permitted to send protocol frames. The authenticated identity established here
is what the server uses for §9 identity derivation.

### 8.2 `password_hash` is a weak group gate, not identity

`password_hash` (sent on `syncplay_group_create` / `syncplay_group_join`; see
`src/client.ts` `createGroup` / `joinGroup`) is an **unsalted SHA-256 hex
string of the group password**. It is:

- **replayable** — anyone who observes one valid `password_hash` on the wire (or
  guesses it from an unsalted dictionary) can re-send it verbatim to enter the
  group;
- **not an identity** — it authenticates *knowledge of a group secret*, nothing
  about *who* the connection belongs to;
- therefore only a **weak gate on group membership**, never a substitute for the
  authenticated connection of §8.1.

The server MUST treat `password_hash` purely as an optional group-entry gate and
MUST derive member/host identity from the authenticated connection (§9), never
from possession of a `password_hash`.

Two provenance facts about the gate's other half. The group id itself is minted
by the live server as `sp_` plus a 64-bit CSPRNG hex (`SyncPlayManager.php:2052-
2054`, `generateGroupId()`, @ `6437e318`), so for a group created WITHOUT a
password the id — unguessable but trivially shareable — IS the only gate; join
attempts against password-protected groups are additionally guarded server-side
by the `JoinPasswordThrottle`. What entropy group ids MUST carry, and whether
id-gated groups require a password by law, are policy questions for the server
owners — noted here, not ruled.

**The composed residual (era `phlix-server` @ `735dba9b`; CURRENCY-ROTATED by
`S-sp-004`, finding phlix-syncplay-011 — this paragraph's `262f01d3`-era math
claimed a ~300-guesses/min/IP ceiling and "reconnecting is free", and the
server has since shipped the remedy that paragraph listed as unshipped).** The
§8.5 bounds table lists the two shipped join throttles apart; read together,
they no longer multiply against the room password. An attacker that already
holds authenticated connections (§8.1) may still open 30 fresh WebSocket
handshakes per 60 s per client IP (`RateLimitProfiles.php:137`, `WS_CONNECT`
`max 30` / `window 60`; the handshake-resolved IP is trusted-proxy aware at
`WebSocketServer.php:849` and the limiter hits at `:898`), and each connection
may fail `password_hash` verification 10 times in its 60 s sliding window before
reject-close (`JoinPasswordThrottle.php:77` / `:80`; enforcement at
`SyncPlayManager.php:2158-2173`, fired only on a `syncplay.invalid_password`
failure, connection-side windows reset on an admitted join at `:2137` and
dropped at close via `onConnectionClose()` `:1082`/`:1092`). But R17-04 as
widened by S-server-auth-28 keys failures per (connection, group) AND keeps a
cross-connection **(client IP, group) failed-join tally that survives socket
churn** (`JoinPasswordThrottle.php:122-142`, `recordFailure()`; the tally is
deliberately NOT cleared by an admitted join or by close, `:144-152`), so
cycling connections grants no fresh budget and reconnecting is NOT free. The
residual online ceiling is the tally-window math, not a product: roughly
**10 wrong digests per minute per (IP, group)**, tripping on either axis with
the same reject-close.

What still bounds the guess space, honestly: the tally is per (IP, group), so one
source spends a separate 10/min budget against each password-protected group; it
is in-memory and process-local (the `:8097` WS worker runs `count=1`, so
per-worker state is server-wide for this socket); and a peer that never received
the handshake IP stamp falls back to the (connection, group) window alone, where
churn does still refresh — the tally only ever tightens, never loosens, the
ceiling. The target is the unsalted digest itself, which
§10.2 records as never rotating while the group lives — so the same guess
space also falls offline to any observer of one valid wire hash (first bullet
above). TLS hides the wire, not the rate. Of the two shaped remedies this
section used to list as unshipped, per-IP keying has now LANDED (the tally
above); binding each join attempt to a per-connection server nonce has not, and
choosing further remedies is server policy, not protocol law: noted here, not
ruled.

**Read that ceiling as the `:8097` direct worst case only.** The `:8804`
hub-relay path is materially throttled against that target, by §8.4's already-stated
laws rather than by any new claim: the group-password regime is server-side only — the
hub's canonical join lane ACCEPTS `password_hash` and IGNORES it (the token's own
`(server_id, owner)` scope is the gate; `SyncPlayRelayWorker.php:2167` @ `b7ad2a3e`),
so no digest is ever checked there, the server-side `JoinPasswordThrottle` never sees
the frame, and there is no failed-attempt oracle to probe; relay membership is an
opaque hub per-connection uuid (§9) and a relay socket cannot address another user's
shadow room at all. The relay's own connect churn is bounded independently by the hub's
pre-auth `rate_limiter.syncplay_mount` budget — 30 handshakes per 60 s per IP
(`RateLimitProfiles.php:336`, `syncplay_mount:<ip>`, phlix-hub @ `b7ad2a3e`).

### 8.3 Consumer-side display-string responsibility

(Cross-reference for the later XSS contract step.) Peer-influenceable display
strings — `group_name`, `member_name`, chat/info `message` — pass through this
library untouched. Consumers MUST escape/sanitize them before rendering in any
UI; this DOM-free library deliberately does not mutate display strings.

> **`member_name` is claimed display data, not identity.** §4.1 takes the
> value from the joining client and the live server stores the claim verbatim
> in the roster — including on the re-home branch, where an already-member
> socket that re-sends `syncplay_group_join` overwrites its roster `name` with
> the new claim, un-gated by password or capacity and with NO rename event on
> the wire (`SyncPlayManager.php` `joinGroup()` re-home branch, which updates
> `name`/`is_active`/`connection_id` only, @ `6437e318`). A server MAY derive
> the display name from the authenticated user record instead of trusting the
> claim. Consumers' security-relevant UX — host-transfer confirmation,
> "who paused this", any moderation context — MUST key on `member_id` (§9),
> never on `member_name`, which any member may rewrite between frames.

### 8.4 WebSocket credential carrier (server `:8097` vs hub relay `:8804`)

The pre-authentication bearer token travels **in the WebSocket handshake**,
and the accepted carrier differs per endpoint. Both endpoints reject the
handshake **before the 101 upgrade** when the credential is missing or
invalid — no frame is ever read on an unauthenticated connection (§8.1).

**Dial paths (normative here; the README mirrors them for quick reference).**
Direct server surface: `wss://<host>:8097/api/v1/syncplay/ws`. Hub relay
surface: `wss://<hub>:8804/syncplay/{server_id}`. Both take the bearer
subprotocol form shown in §8.1. The two paths differ in load-bearingness:
the `:8097` listener gates on the handshake credential and does NOT route on
the path — `/api/v1/syncplay/ws` is the estate convention every current dialer
uses, and new clients SHOULD send it, but nothing on that port dispatches by
it; the hub `:8804` path IS routing — `{server_id}` selects the shadow scope,
and a path without the segment never reaches auth: `parseServerId()` fails and
the socket is answered a real close frame, code 1011 do-not-retry, before any
frame is read (`phlix-hub/src/SyncPlay/SyncPlayRelayWorker.php`
`onWebSocketConnect()` @ `20d0e785`, method names durable per §1 item 6).

**Credential hygiene on the transitional `?token=` lane.** Operators MUST scrub
or redact `?token=` from access logs, proxy configurations, and any error page
that echoes the request URI. Clients MUST NOT log a dial URL that carries a
credential — log the endpoint without its query.

**Frame hygiene: never log decoded frames (finding phlix-syncplay-045).**
Consumers MUST NOT log decoded `syncplay_*` frames or their raw JSON.
`syncplay_group_create` / `syncplay_group_join` carry `password_hash` (§4,
§8.2) — a replayable room gate that §10.2 records as never rotating while the
group lives — so a frame-logger persists the room key next to the §8.2
offline-cracking target, the same leak the dial-URL rule above exists to
close. Log the frame `type` (and `group_id` where you need routing
context); never the payload.

> **Owner ruling — the group-secret entropy law stays deferred
> (phlix-syncplay-045(a) disposition).** Whether group ids and group secrets
> MUST carry a stated entropy floor is server-owner policy, not protocol law:
> §8.2 records the question as "noted here, not ruled", and this section
> mints no entropy MUST. The hygiene laws above (never log a credential-
> bearing dial URL; never log decoded frames) are the protocol-side half of
> the exposure story; the entropy floor remains an open owner item, not an
> oversight of this document.

**Transport frame budgets (finding phlix-syncplay-041).** This library
imposes no byte budget on the wire in either direction — and the review-era
premise that `serializeMessage` refuses >64 KiB payloads on OUTBOUND does not
match the shipped code: `serializeMessage` is a pure `JSON.stringify`
(`src/framing.ts`), and its only outbound refusals are the structural laws of
§2 plus the senders' field validation. Inbound is symmetric: `handleIncoming`
`JSON.parse`s whatever the transport hands it, before any size guard. The
real bounds are carrier-side and tabled in §8.5: the hub `:8804` caps inbound
packages at 10 MiB (`InboundPackageCap`; the socket dies at the boundary,
no `error_code` frame), while the server `:8097` declares no cap of its own
(inherited vendor default — the `R-SP-W2-03` duty). Browsers cap WebSocket
message size at runtime; RN and Tizen stacks historically do not. Consumers
on an unbounded transport MUST therefore cap inbound frame size at the
transport layer before feeding bytes to `handleIncoming` — a hostile 100 MB
frame is otherwise parsed whole into memory.

| Endpoint | CURRENT law | Notes |
|----------|-------------|-------|
| Server direct WS `:8097` | **SHIPPED three-carrier resolution** (era phlix-server `262f01d3`): (1) the `Sec-WebSocket-Protocol: bearer, <jwt>` **two-entry subprotocol is PREFERRED** (priority 1, the estate TARGET); (2) the `phlix_session` session cookie RIDES THIRD (`AuthController.php:47` names the jar) — a same-origin browser socket sends it automatically so a hosted SPA needs no explicit credential — but only past the strict state-changing request-origin gate (`CookiePolicy::stateChangingRequestOriginAllowed`, `phlix-server/src/Auth/CookiePolicy.php:273-280`: byte-exact host, both-or-neither ports, both `Origin` and `Referer` absent FAILS CLOSED, `Sec-Fetch-Site: cross-site` belt rejects first), and a cookie-authenticated handshake is answered **NO** `bearer` marker on the 101 (`WebSocketServer.php:860-862`); (3) the legacy `?token=<jwt>` query is **REFUSED BY DEFAULT since CP-024 PHASE B** — an opt-in ladder decides every query handshake: EXPLICIT ENV `PHLIX_WS_QUERY_TOKEN` (restart-class; **REFUSE-ALL-NOT-ALLOW since phlix-server-auth-050, 2026-12-01** — of SET values only `allow` or `true` (case- and trim-tolerant) allow, `deny` refuses, and EVERY other word — `off`, `false`, `0`, `disabled`, any misspelling — refuses FAIL CLOSED with one bounded boot warning that names the knob and never its bytes; the PHASE A vocabulary this replaced, in which exact `deny` was the only denier and garbage failed OPEN to allow, is RETIRED — see the env-law note under this table) **>** ADMIN ROW `auth.ws_query_token` (allow/deny enum read LIVE per handshake, so a flip lands on the next connection; an unusable or unreadable row normalizes to DENY with a bounded warning that never logs the stored value) **>** shipped **DENY**, the only shipped default. Law SSOT `SyncPlayAuthMiddleware::resolveHandshakeToken()` — `phlix-server/src/Server/WebSocket/SyncPlayAuthMiddleware.php:578-605` (docblock `:535-577`); gate ladder SSOT `QueryTokenGatePolicy::allowsQueryCarrier()` — `phlix-server/src/Server/WebSocket/QueryTokenGatePolicy.php:125-162` (precedence docblock `:35-63`, row key const `:87`); handshake gate `phlix-server/src/Server/WebSocket/WebSocketServer.php:741-830`. Full law doc: phlix-server `docs/dev/WEBSOCKET_AUTH_CARRIERS.md` @ `262f01d3`. | Missing/invalid/expired credential still rejects **pre-101** (§8.1), and a query-gate refusal removes the connection and closes **before** the 101 with no envelope — zero new wire codes (`WebSocketServer.php:800-818`). The env tier wins BOTH directions (deny outranks a row-allow; allow outranks a row-deny as the straggler hatch), and the gate never runs for a bearer or admitted-cookie leg (CP-006 precedence). Bearer and query present with **different** credentials also rejects pre-101 (pool removal + reap + redacted forensics warn, `WebSocketServer.php:762-777`) — the law sits EXACTLY between the two EXPLICIT carriers: the ambient cookie may be stale, so an explicit credential silently outranks it (priority IS the disclosure), and a refused cookie never blocks the query carrier. A client that **offered** `bearer` and passed is answered `Sec-WebSocket-Protocol: bearer` on the 101 — marker only, never the token, and gated on the offer (`WebSocketServer.php:829`, `:858-869`; echo const `SyncPlayAuthMiddleware.php:77`). Reject logs pass through `redactTokenQuery` (`SyncPlayAuthMiddleware.php:636-641`), masking every `token=` param case-insensitively. New clients MUST dial the bearer form; `?token=` is legacy opt-in-only. |
| Hub SyncPlay relay `:8804` | `Sec-WebSocket-Protocol: bearer, <token>` **two-entry subprotocol** (or `Authorization: Bearer` header) **only** — a `?token=` query is refused (S237; era phlix-hub `b7ad2a3e`): the reader is `ClientRelayWorker::extractClientToken()` called at `phlix-hub/src/SyncPlay/SyncPlayRelayWorker.php:907` (carrier law docblock `:67-70`; the `$_GET['token']` it replaced was doubly broken — insecure by placement, and Workerman 5 never populates `$_GET`). The relay runs **no** cookie arm — the `:8804` surface admits no `phlix_session` jar and stays bearer-subprotocol-only by design. JS clients: `new WebSocket(url, ['bearer', token])`. | The 101 echo answers with the `bearer` marker only — never the token, and only to a client that OFFERED the bearer subprotocol (an `Authorization`-header-only dial gets no echo): `phlix-hub/src/SyncPlay/SyncPlayRelayWorker.php:925-956` (consts `:223`, `:231`). |

**The env tier is refuse-all-not-allow (phlix-server-auth-026; cured server-side
by phlix-server-auth-050, 2026-12-01).** `PHLIX_WS_QUERY_TOKEN` is read once at
boot (restart-class) and adjudicated by `QueryTokenGatePolicy::envTierAllows()` —
`phlix-server/src/Server/WebSocket/QueryTokenGatePolicy.php:199-213` (precedence
docblock `:35-70`), era `phlix-server` @ `4c5bd6a0`. Of the SET values only
`allow` or `true` allow — case- and trim-tolerant, so `ALLOW` and ` deny ` land
exactly where spelled — `deny` refuses, and **every other word refuses**: `off`,
`false`, `0`, `disabled`, any typo all deny, each with one bounded boot warning
that names the knob and never the operator's bytes (`logUnrecognizedEnv()`,
`:223`). The vocabulary this replaced (PHASE A: exact `deny` the only denier,
anything unrecognized failing OPEN to allow) inverted the intent of an operator
who spelled the knob like a boolean — an attempted disable became an allow at a
security gate — and fail-closed is the only direction a typo may point there.
**Operator consequence:** a misspelled value is a DENY, never a silent allow, so
a host that believes it opted the legacy `?token=` carrier in and finds it
refused should check the boot log for that warning rather than assume the value
took. The admin-row tier beneath it already denied on anything unusable
(`allowsQueryCarrier()`, `:148-187`; the `auth.ws_query_token` row key const
`:99`), and shipped PHASE B default stays DENY. The estate law doc
`phlix-server/docs/dev/WEBSOCKET_AUTH_CARRIERS.md` §"Server-side retirement
gate (CP-007 + CP-024, COOKIE-DESIGN.md §4.1)" carries the same posture — this
spec and that doc are now on the same side.

**Room-vocabulary dialect on `:8804` (owner decision #14, phlix-hub
`cc1e128`).** The relay's room lane now serves this canonical §3 catalog. A
connection latches its dialect on the first `syncplay_*` frame it sends and
every subsequent reply arrives in the same dialect; `syncplay_`-prefixed
names outside the 19 are refused loudly (`syncplay_error`
`UNKNOWN_MESSAGE` — the canonical floor is CLOSED, mirroring `:8097`), while
the legacy unnamed bare room vocabulary keeps its open verbatim-relay floor.
The legacy bare room vocabulary (`group_join`/`room_state`/`client_joined`/
`client_left`/`time_sync`) stays handled for compatibility but has **zero**
live consumers in the estate. `pending_command` (the push/Alexa lane) is an
orthogonal frame family delivered to every authenticated socket of the target
user regardless of dialect — a client may run two `:8804` sockets per
(server, owner), one command lane and one room lane (the hub's
`deliverToUser` fans out to all matching connections).

The hub is a relay without the server's group store, so its canonical replies
carry documented deviations from the full `:8097` laws: identity is a
hub-issued per-socket client id surfaced as `your_id`/`member_id`; rooms are
shadow-scoped per (server_id, owner user_id), which makes cross-user parties
over the relay impossible by construction; the first member is host and a
host departure elects the longest-present member (broadcast `syncplay_info`
per §6 on join/leave, `syncplay_host_elect` followed by the refreshed
`syncplay_group_state` on election); `syncplay_playback_sync`'s `server_time`
is **milliseconds** here — the hub arm of the §4 unit law's named exception
(§4 is the single authority; the `:8097` server-stamped arms are the seconds
side and `SyncPlayClient.serverTimeToMs` normalizes them at parse, so
consumers receive ms on both carriers); server-initiated
`syncplay_time_sync` has no hub producer and its inbound use is refused
(`hub.protocol_unsupported`) because the hub holds no clock authority beyond
`syncplay_time_ping`/`_pong`; `password_hash` is accepted and ignored (the
token's own (server, owner) scope is the gate); and the S446 out-of-sync
nudge (`syncplay_playback_sync`'s additive `nudge` object — a producer that
exists only in the `:8097` server, `SyncPlayManager.php:1569-1585`
@84e55800; the hub lane runs no out-of-sync policy and its
`handleCanonicalPlaybackSync()` reply, `SyncPlayRelayWorker.php:1673-1680`
@f85f48ec, never stamps the key) is not relayed — on that carrier the
`onPlaybackSync` nudge argument is always `undefined`.

That silence has a stated consequence: a hub-lane party has no server-side
out-of-sync policy, so drift blindness there is **permanent unless the
consumer self-monitors**. Hub-lane consumers MUST compute drift themselves
from the echoed playhead-bearing frames — §5's adjusted-position machinery,
which the reference library runs on every `onPlaybackSync` ingest whichever
carrier fed it — and own any correction UX locally; nothing on `:8804` will
ever tell them they are behind.

The first consumer of the relay's canonical lane is phlix-mobile-client
`13715d0`, whose interim `RELAY_NOT_SUPPORTED` refusal was lifted in the same
owner decision; it dials `['bearer', <relay token>]` and speaks this catalog
unchanged — the §4–§6 frame shapes the hub replies with are parsed by the
same code as the server's.

Fleet status (re-verified 2026-09-30 against each repo's `origin/master` tip;
an earlier pass of this table was tip-stale at authoring): the bearer flip has
landed in phlix-ui `324b4122` (`src/api/syncplay.ts` flipped at `be9a5fc5` /
`c0b6af04`; this tip commit regenerates `dist/` and the re-tag that publishes
it is still pending, owner-gated), phlix-tizen-client `348c6e7` (flip +
empty-token subprotocol bail at `6707ed3` in
`src/stores/useSyncPlayStore.ts`; this tip commit only refreshes the committed
`package/` build output), phlix-mobile-client `bdbe1e1`
(`src/syncplay/wsEndpoint.ts`), phlix-roku-client `07eef68`
(`source/lib/SyncPlayProtocol.brs`) and phlix-console-client `2f0ecf5` (native
`websocketClientProtocol` seam in `src/Api/SyncPlay/SyncPlayService.php` since
`04a1590`; this tip commit adds the `WebSocketDialer` `wss://` TLS-dial fix).
This fleet paragraph is era-pinned, and the era moved: at the
`@phlix/ui#v0.99.7` pins the LAST estate `?token=` producers were the vendored
ui bundle chunks booted by phlix-windows-client and phlix-tizen-client (the tag
predated both flip commits). Both clients have since re-pinned through the
`v0.99.13` cascade (disk-verified 2026-11-03), so current estate dials ride the
bearer subprotocol. `?token=` is no longer accepted by
default anywhere in the estate: CP-024 PHASE B shipped the query carrier as
deny-by-default on `:8097`, so a host runs it only for third-party or
pre-cascade builds by opting in through the named ladder (admin row
`auth.ws_query_token=allow`, or env `PHLIX_WS_QUERY_TOKEN=allow`); removing the
branch outright (PHASE C) remains the owner call — never an assumed date.

`@phlix/syncplay` itself opens no socket, so all three carriers are consumer
transport concerns. The two-entry bearer subprotocol is now the universal
estate carrier — it is accepted on **both** surfaces above; the `phlix_session`
cookie arm exists only on `:8097`, and only for same-origin browser sockets
that clear the strict request-origin gate; and the `?token=` lane exists only
on `:8097` where an operator has explicitly opted it in via the ladder above —
it MUST NOT be added to new code paths (the hub refuses it outright).

**Transport encryption is a deployment concern, not a wire field (`:8097`).**
The server's SyncPlay worker binds a PLAINTEXT `websocket://` listener
(`phlix-server/src/Server/WebSocket/WebSocketServer.php:214`); it holds no TLS
context of its own, so `wss://` on the dial path (§8.4's dial form) is served by
an EXTERNAL reverse proxy / termination layer, not by the socket server. That
means "the credential MUST ride an encrypted transport" cannot be enforced from
inside this protocol — it is a deployment obligation on the operator, and the
bearer subprotocol's secrecy (§8.4) only holds where the operator has actually
put TLS in front of `:8097`/`:8804`. Whether the contract MUST declare `wss://`
required (which binds every deployment and both server/hub config stories) is an
OPEN owner+transport decision — it is NOT ruled here, and no MUST is minted for
it in this document.

### 8.5 Bounds the server actually enforces today (observed)

The §8 lead-in says every security guarantee is a server responsibility; this
subsection records which resource bounds that server ALREADY enforces on the
wire (era `phlix-server` @ `98d7f691`), so a consumer sizing its client or a
reviewer auditing "is this capped?" reads current fact rather than intent. These
are descriptive observations of shipped behavior; they add no new client
requirement. A value marked *error* carries the named `error_code` back to the
client; the socket otherwise survives. Rows added after the original
`98d7f691` pass carry their own era stamps in the Site column, so every row
reads against the commit it was actually observed in.

| Bound | Value | Site | On breach |
|-------|-------|------|-----------|
| WS handshake rate (per IP) | 30 / 60 s | `RateLimitProfiles.php:137` (`WS_CONNECT`, `max 30`, `window 60`) | handshake refused before `101` |
| Join-password attempts | 10 failed / 60 s per (connection, group) AND per (client IP, group) | `JoinPasswordThrottle.php:77` / `:80`, `recordFailure()` `:122-142`; enforced `SyncPlayManager.php:2158-2173` @ `735dba9b` (see §8.2) | socket reject-closed with `syncplay.join_failed`; the IP tally survives reconnects, §8.2 |
| Members per group | 50 | `GroupState.php:118` (`MAX_MEMBERS`), enforced `addMember` :422 @ `98d7f691` / joinGroup `SyncPlayManager.php:840` @ `98d7f691` | `syncplay.group_full` |
| Queue length | 1000 | `GroupState.php:128` (`MAX_QUEUE_SIZE`), enforced append :907 / wholesale-set `SyncPlayManager.php:1266-1272` | `syncplay.queue_limit_exceeded` |
| Per-member nudge rate | 1 / 1000 ms | `GroupState.php:157` (`NUDGE_COOLDOWN_MS`), `claimNudgeSlot` :875 | nudge suppressed (silent, §4.2) |
| Inbound package size — **hub relay `:8804`** | **CAPPED** — `InboundPackageCap::MAX_INBOUND_PACKAGE_BYTES` = 10485760 (10 MiB), a repo-declared value | `phlix-hub/src/Relay/InboundPackageCap.php` (const); wired at TCP-accept through `InboundHandshakeGuard::compose()` in `src/SyncPlay/SyncPlayRelayWorker.php:631-635` (era `phlix-hub` @ `b7ad2a3e`) | vendor `Input` refuses to buffer past the cap and CLOSES the connection — no `error_code` frame; the socket dies at the boundary. The same declared cap is pinned on all four hub WS surfaces (`:8802` `RelayWorker.php:323`, `:8803` `ClientRelayWorker.php:330`, `:8804` `SyncPlayRelayWorker.php:632`, `:8805` `FederationWorker.php:338`) |
| Inbound package size — **server direct `:8097`** | **UNCAPPED by any WS-rail declaration, but no longer numberless** — the estate names the ceiling today for the HTTP rail only (S-http-28): `ListenEndpoints::DEFAULT_HTTP_MAX_PACKAGE_SIZE` = 10485760 (10 MiB). The `:8097` SyncPlay worker deliberately keeps the INHERITED vendor default — `Workerman\TcpConnection::$defaultMaxPackageSize`, numerically the same 10485760 — so the WS bound is real but vendor-owned, not an estate decision | `src/Server/Runtime/ListenEndpoints.php:97-121` (const `:121`), assigned per HTTP connection at `start.php:326-328`; the WS rail's keep-it-inherited choice is pinned by `tests/Unit/Server/Workerman/HttpRequestSizeCeilingGuardTest::test_the_websocket_rail_stays_inherited_by_decision` `:100`, and the per-rail picture is `docs/dev/REQUEST_SIZE_LIMITS.md` (era `phlix-server` @ `4c5bd6a0`) | oversized WS frames close the connection at the vendor boundary — no `error_code` frame, same as the hub leg. What this row's earlier claim ("no `maxPackageSize` write exists anywhere in `phlix-server/src/`") got wrong is ownership, not magnitude: a vendor bump still moves the WS wire bound with no estate decision, because the WS listener inherits rather than declares — the asymmetry the hub leg closed with its own const and the server's WS rail has NOT (server-side WS declaration is `R-SP-W2-03` duty) |
| Chat message length | `MAX_CHAT_MESSAGE_BYTES` = 2048 | `GroupState.php:157` (era `phlix-server` @ `262f01d3`), enforced at the WS boundary `SyncPlayManager.php:1417-1420` (`truncateUtf8`) and again in `GroupState::addChatMessage` `:1035-1037` (`mb_strcut` belt — stored bytes are exactly the broadcast bytes) | **truncated** on a UTF-8 codepoint boundary; a body that is whitespace after truncation is dropped silently |
| Group / member display name | `MAX_NAME_BYTES` = 128 | `GroupState.php:156` (era `phlix-server` @ `262f01d3`), enforced `SyncPlayManager::createGroup()` `:720-728` and `joinGroup()` `:827-833` (before the lookup, so the S289 idempotent-rejoin name refresh is covered too) | **refused** — the over-cap slot is named inside the existing `syncplay.create_failed` / `syncplay.join_failed` envelope; both REST and WS rails inherit the guard; no new wire codes |
| Queue item `media_id` | `MAX_MEDIA_ID_BYTES` = 64 | `GroupState.php:158` (era `phlix-server` @ `262f01d3`), enforced in the wholesale-set parser `SyncPlayManager.php:1322-1325` | **refused all-or-nothing** (the LOW-2 law) via the existing `syncplay.queue_limit_exceeded` envelope; the current queue is left untouched |
| Queue item `media_info` | `MAX_MEDIA_INFO_BYTES` = 4096, budgeted on the **ENCODED** size | `GroupState.php:159` (era `phlix-server` @ `262f01d3`), enforced `SyncPlayManager.php:1336-1342` | refused via the same envelope; the `json_encode` probe doubles as the representability gate (an opaque payload `json_encode` cannot represent, e.g. a decoded INF, refuses on the same arm) |

The four caps above (SH-016, shipped `96a2ee90` era, re-verified at `262f01d3`) plus the hub/server package-size asymmetry replace what this subsection previously disclaimed: the field LENGTH legs and the hub's frame-size leg are shipped behavior and are now tabled; so is the server's package-size declaration — but only for the HTTP rail (S-http-28). The `:8097` WS rail's own declaration is still not shipped, and that is the asymmetry the row above now describes precisely rather than by absence.

What is **not** bounded on the wire today is a per-connection COMMAND frame rate and a defined malformed-input close-code matrix. The server absorbs every inbound command frame at whatever rate a client sends (the library's `seekThrottleMs` coalescing in §9.1 is CLIENT-side pacing and relieves nothing server-side); oversized/over-long payloads and structural garbage ride the caps tabled above where one exists and are otherwise handled only by the `type`-dispatch + JSON-parse guards in §2, not by a rate budget. That remaining normative rate matrix — including any delegation to the contracts registry for shared limits — requires new enforcement across every producer (including the server's own rebroadcasts) and is deferred to the contracts wave (`R-SP-W2-03`); it is not something this lane can normalize because there is no shipped behavior to describe.

---

## 9. Server-derived identity contract (`member_id` / `host_id`)

`member_id` and the various host ids (`current_host_id` / `new_host_id` in
`syncplay_host_transfer`, and the `member_id` carried on every playback command)
are **self-asserted by the client on the wire**. In `@phlix/syncplay` they are
populated from the constructor `memberId` option (see `createGroup`,
`joinGroup`, and the playback senders in `src/client.ts`). **A client-supplied
id is a convenience/echo value only and MUST NOT be trusted for authorization.**

A correct server MUST:

1. **Derive the effective `member_id` from the authenticated connection** (§8.1)
   and use that derived id for all authorization decisions. It MUST IGNORE the
   client-supplied `member_id` for any access-control purpose; the client-supplied
   value MAY be used only for obvious self-reference detection and for logging,
   never for anything else.

2. **Authorize host-only actions by connection identity, not by claimed id.**
   The host-only COMMANDS are `syncplay_playback_play` / `_pause` / `_seek` /
   `_queue` and `syncplay_host_transfer`: each MUST be authorized by checking
   that the *authenticated connection* is the current host — never by trusting
   the `member_id` / `current_host_id` fields the client placed in the frame.
   (M-SYNCPLAY-17 correction, aligned to both live producers: the server's
   `NOT_HOST` gates sit on play / pause / seek / queue / transfer —
   phlix-server `SyncPlayManager.php:1071, :1123, :1169, :1219, :1413` @
   3cfd26c2 — and the hub relay mirrors that set — phlix-hub
   `SyncPlayRelayWorker.php:1605, :1707, :1873` @ 34ae8e3e. The old list
   gated `_sync` and omitted `_queue`: both wrong.) For host transfer, the
   server authorizes the transfer by the connection's authenticated identity
   and sets the resulting host id authoritatively.
   `syncplay_playback_sync` is **not** in that set: it is a member-permitted
   STATE REPORT (see §9.1). Both producers guard it only for authentication
   and membership — server `handlePlaybackSync()` :1593 (`NOT_AUTHENTICATED`
   :1600, `NOT_IN_GROUP` :1608, no `NOT_HOST` arm anywhere in the body; its
   own docblock, :1562: "Any member can request a playback sync"); era
   `phlix-server` @ `262f01d3`. Hub
   `handleCanonicalPlaybackSync()` :2454 (docblock :2415: "state report,
   anyone may send"; sole guard `NOT_IN_GROUP` :2458); era `phlix-hub` @
   `65a0bc9d`. The ungated arm is
   intentional law, not a server gap: the whole S446 per-member drift policy
   (the server ingests every reporter's position at :1632 and aims a nudge at
   the drifting member — :1649-1650, :1673-1711) exists only because non-hosts report,
   and §9.1's S294 re-anchor design starves without them.

3. **Set the true sender id on rebroadcast.** When the server rebroadcasts a
   command to the group, it MUST stamp the authoritative sender `member_id`
   (derived from the sender's authenticated connection), overwriting whatever the
   sender claimed.

### 9.1 Echo-suppression depends on the server-set sender id

`@phlix/syncplay` suppresses its *own* echoed playback/seek commands by
comparing the inbound frame's `member_id` against this client's `memberId` (see
the echo-suppression checks in `handlePlayback` and `handleSeek` in
`src/client.ts`). This is **safe only because the server is expected to set the
true sender id on rebroadcast (§9 item 3)**.

**Per-frame-type exception (S294):** `syncplay_playback_sync` is a STATE REPORT,
not a command — the server broadcasts it to EVERY member including the sender,
stamped with the HOST id (it excludes nobody for this type, unlike play/pause/
seek). The host MUST therefore consume its own echoed `playback_sync`: in a
one-member group that frame is the only re-anchor source. Self-echo suppression
applies to COMMAND frames only (`syncplay_playback_play` / `_pause` / `_seek`).

If the server failed to overwrite the sender id, a malicious peer could spoof
*your* `member_id` on a legitimate command and cause your client to silently
drop it (a denial-of-action). The client cannot defend against this on its own —
it is acceptable **only** under the §9 contract that the server replaces the
sender id with the authenticated one before rebroadcast. This caveat is the
reason the suppression key is `member_id`; see also the host-recompute flow,
which trusts the same server-set ids (§9 item 3).

Send **pacing** is likewise client behavior, not wire shape:
`@phlix/syncplay` coalesces key-repeat seek bursts into at most one
`syncplay_playback_seek` frame per throttle window before the frame reaches the
wire (README "Command repeat policy"; `seekThrottleMs`). Since S-sp-031 the
trailing frame of a window is *at most* one in earnest: a pending target
superseded by an accepted `syncplay_group_state` whose position has reached or
passed it, or aged past the window plus timer grace at flush time, is dropped
client-side and never reaches the wire at all — servers see fewer seek frames,
never a different frame shape. Nothing in this
section changes for the frames that do arrive — the server authorizes and
re-stamps each one exactly as above.

### 9.2 Client-side coupling: ctor `memberId` MUST equal the stamped identity

This section's server law has a mirror obligation for consumers of
`@phlix/syncplay`. The library's local identity decisions — `isHost()`
(`group.host_id === memberId`) and the §9.1 echo suppressions
(`msg.member_id === memberId`) — compare the **constructor** `memberId`
against ids the server derived from the *sender's* authenticated connection.
For those comparisons to mean anything, the ctor value MUST equal the identity
the server will stamp for **this** connection — the `your_id` the join/create
ack carries:

- Direct `:8097`: the authenticated **user id** (JWT subject). Producer bytes:
  phlix-server `SyncPlayManager.php:1939` and `:1995` — both
  `'your_id' => $memberId,`, with `$memberId = $connection->getUserId()` at the
  handler heads `:1907`/`:1963`; era `phlix-server` @ `262f01d3`. REST
  `SyncPlayController.php:173`/`:267`/`:305` (`$memberId = $userId`, fed by
  `$userId = $request->userId ?? '';`, S289). Both
  knowable before dialing (the auth layer holds it).
- Hub relay `:8804`: a hub-generated **per-connection uuid**
  (phlix-hub `SyncPlayRelayWorker.php:887` — `Ids::uuidV4()` inline in
  `onWebSocketConnect()` `:834`; the old `generateClientId()` helper folded
  away; era `phlix-hub` @ `65a0bc9d`),
  echoed as `your_id` at `:2251-2256`. NOT knowable before the first
  `group_state`; the client surfaces `your_id` through `onState` and
  reconciles nothing on its own initiative — the ctor id is adoptable, not
  immutable: `SyncPlayClient.adoptServerIdentity()` (S-syncplay-03) installs
  the server-stamped id when the consumer calls it, and
  `SyncPlayClientOptions.onIdentityMismatch` names every contradicting stamp
  — the consumer adopts it.

A fabricated/mismatched ctor id yields exactly two observable defects:
`isHost()` permanently false for a true host (mobile's dead-host bug class —
UI controls inert even though §9 item 2 authorization would accept the
commands), and self-echo suppression dead — the member's own re-stamped
commands pass the `=== memberId` test as foreign and double-apply. The full
law and both carriers' coordinates are documented on
`SyncPlayClientOptions.memberId` (`src/client.ts`).

### 9.3 Concurrent connections for one identity (observed; era `phlix-server` @ `98d7f691`)

§9.2 fixes the identity VALUE per carrier. This subsection states what happens
when TWO sockets present the SAME `:8097` identity at once — the law the review
found undefined — and it is already shipped, so it is recorded descriptively
(adds no new client requirement):

- **Server `:8097` is one-seat-per-identity, last-wins.** Because the identity
  is the authenticated user id (JWT subject) and NOT a per-socket value, a
  second socket that joins the same group with the same id does NOT create a
  second member — `joinGroup()` detects the membership and re-homes
  idempotently (`SyncPlayManager.php:791-812` @ `98d7f691`, the S289 branch): the one member
  record is kept, its display name is refreshed, its `connection_id` is
  re-pointed to the newest socket, and the stale reverse-map entry for the
  previous socket is dropped. Broadcast delivery follows the stored (newest)
  `connection_id`, so the MOST-RECENT dialer is the only socket that receives
  group traffic; an earlier socket of the same identity goes silent-to-delivery
  without its membership being removed. This is test-pinned server-side —
  `SyncPlayManagerTest.php:256 testJoinIsIdempotentForExistingMember` and
  `:285 testIdempotentJoinRepointsToNewestConnection` — so it is the durable law,
  not a race artifact.
- **The re-homed-OUT socket's close does not evict the survivor.** When the
  older socket later drops, `onConnectionClose()` looks up
  `connectionToMember[$oldConn]` — which the re-home already unset — gets `null`,
  and returns WITHOUT calling `leaveGroup` (`SyncPlayManager.php:988-1002`). So
  the two tabs / reconnect / REST-vs-WS cases all collapse to one member and
  never cross-evict. (The earlier review figure that "a second socket's drop
  evicts the first device" described the PRE-S289 state; it is cured.)
- **Hub relay `:8804` is the opposite, by construction.** Identity there is a
  hub-generated PER-CONNECTION uuid (§9.2), so every socket is a DISTINCT member
  and each receives fan-out on its own connection id — there is nothing to
  re-home and no collapse. The two carriers' concurrent behavior differs
  because their identity models differ.

The product question the review really raised — whether a two-device household
on one account should get TRUE multi-device fan-out on `:8097` (both sockets
receive, membership keyed per connection rather than per user) — is a change to
the server's identity/delivery model and is deferred to the contracts wave
(`R-SP-W2-02`); it is not what the wire does today and so is not stated as law.

---

## 10. Reconnect & resume recovery

`@phlix/syncplay` owns **no socket and no periodic timers** — the consumer's
transport opens, closes, and reconnects the WebSocket; the library's only
timer at all is the one-shot seek-coalescing flush, disarmed by every reset
path (`onDisconnect()`, `destroy()`). The library only models the
SyncPlay *state* that depends on a live connection, and exposes one method to
reset it.

### 10.1 The transient state a disconnect invalidates

When the underlying WebSocket closes or errors, three pieces of client state
become stale and MUST be discarded before reconnecting:

1. **Time-sync samples + drift** — a reconnect may take a new network path, so
   offsets/drift measured on the dead connection would corrupt the first
   post-reconnect sync. `TimeSync.reset()` clears samples and restores
   `driftRate = 1.0`.
2. **Group membership** — the server-side membership is gone once the socket
   drops; the client's `group` MUST become `null` until a fresh
   `syncplay_group_state` arrives.
3. **The outstanding ping** — a late `time_pong` from the dead connection MUST
   NOT seed a sample, so the recorded send time (`lastPingSendTime`) is dropped.
   `onDisconnect()` also bumps a connection-generation counter; a `time_pong`
   without an echoed `client_time` is accepted only against a ping sent in the
   current generation (the pre-echo legacy shape stays valid within-epoch).

**Server-side mirror of item 1 — the §4.5 advisory is per-member and dies with the
membership (phlix-server-auth-027).** The `syncplay_time_sync` reply reads a
`TimeSync` instance the server keeps per authenticated member id
(`estimatorFor()`, `phlix-server/src/Session/SyncPlay/SyncPlayManager.php:1530-1533`
@ `4c5bd6a0`) and feeds ONLY from that member's own `time_ping` traffic
(`observeClientClock()` `:1551-1566`; the process-wide aggregate at `:1565` is
`getStats()` scaffolding, not a wire frame — §4.5). That per-member entry is
reaped at every membership-teardown site: `onConnectionClose()` `:1082` →
`leaveGroup()` `:1099` clears it at `:1036`, and the bridge-merge and group-unindex
arms do the same (`:470`, `:538`). So a reconnect carries NO server-side advisory
state across the drop: the rejoined member's first `time_sync` answer is the
constructor-fresh empty buffer — `offset_ms` 0, `latency_ms` 0, `drift_rate` 1.0,
`is_stable` false — until it pings again on the new connection, exactly the state
§4.5 documents for a never-pinged member. The honest-zero leg is unchanged by any
of this: `latency_ms` is 0 for the whole life of a server-side estimator because
the server never measures the client's network path (§4.5's field-by-field list),
reconnect or no reconnect. One asymmetry, stated so nobody "fixes" it the wrong
way: an authenticated member who pings WITHOUT ever joining holds its estimator
across a socket swap — no `$memberToGroup` teardown site ever fires for it, since
it was never indexed (`:127-134` lifecycle docblock). Recovery law is unchanged
either way: §10.2's last step (resume `pingTime()`) is what re-feeds both sides.

Pacing while connected is likewise client law, not wire shape: `pingTime()`
with a ping outstanding MUST be ignored — a pong can only be attributed to the
one recorded send time, so stacked pings would return as mismatched echoes the
estimator refuses. An unanswered ping older than `MAX_ACCEPTABLE_RTT` can never
seed a sample (any such sample would itself be rejected on `rtt`), so it is
treated as lost and the next call may re-ping; a matched pong frees the slot
even when it omits `server_time`.

**Post-leave echo — the intended-membership latch.** Item 2 discards state on an
*involuntary* drop; a *voluntary* `leaveGroup()` is a stronger claim: the client
MUST NOT re-adopt the room it just left, and a `syncplay_group_state` echo still
in flight on the server side MUST be refused. The client therefore carries a
per-instance intent flag: armed at construction (a server-pushed first state is
a legitimate adoption), re-armed by every explicit `joinGroup()`/`createGroup()`
before their dispatch — a throwing send sink still counts (the caller asked to
join either way) — and disarmed by `leaveGroup()` before its `group_leave`
ships. While disarmed, an inbound `group_state` is refused whole through the
`'malformed'` frame-drop lane (the same vocabulary post-leave `playback`/`seek`/
`playback_sync` echoes already use): zero writes to the cached group, and no
`onState`, roster-diff `onMemberLeft`, or identity-mismatch probe fires for a
refused frame. `onDisconnect()` does NOT disarm — item 2's fresh-state adoption
stays lawful, and §10.2's recovery re-arms by re-joining. `destroy()` needs no
latch write; its routing halt already admits zero frames. The ONLY way back to
adoption is an explicit join: want the room, `joinGroup()` again.

**Stale replay — the opportunistic monotonic-stamp guard.** An in-flight or
deliberately replayed `syncplay_group_state` carrying an OLDER server stamp
would otherwise rewind the room whole: the cached playhead jumps back, `onState`
fires, consumers seek backwards. The envelope `timestamp` orders this: both live
producers mint it server-side at emit — `phlix-server` `Messages::frame()` strips
any client-supplied copy of the envelope keys and stamps `microtime`-ms on every
frame, `phlix-hub` `SyncPlayRelayWorker::canonicalFrame()` does the same with the
server clock — so within one producer's clock it is a send-time ordering no
payload writer can forge. A client MUST therefore fold a `group_state` whose
trusted stamp (finite, epoch-band, unit-normalized — the §4 stamp-trust law) sits
more than the clock-step tolerance (2000 ms, the estate's own repair-loop
magnitude) below the stamp of the LAST ADOPTED fold OF THAT ROOM by refusing the
frame whole through the `'malformed'` drop lane with zero side effects: no
room-change seek cancel, no store write, no `onState`, no roster diff, no
identity-mismatch probe. The guard is opportunistic, never stricter
than the data allows: a stamp absent or untrusted on EITHER side adopts (absence
is not evidence of staleness); an EQUAL or within-tolerance-older stamp adopts —
the drop is a strict magnitude comparison, so it CANNOT discard a fresher state
(same-millisecond refreshes are real on ms clocks). The watermark FOLLOWS every
adopted trusted stamp in both directions, so a sustained server clock step moves
the guard with the clock instead of freezing the room behind a stale epoch. The
slot is single and scoped to the last adopted room — a stale stamp for a
DIFFERENT room is not the convicted class and adopts, moving the slot — and it is
deliberately NOT reset by `leaveGroup()` or `onDisconnect()`: the stale backlog
in flight across a reconnect IS the replay class, and honest fresh frames always
outrank a surviving watermark. It keys on the stamp, never on the playhead — a
position rewind behind a fresh stamp is a real server-side seek and adopts. This
is an ordering law, not frame identification: no dedup/sequence field exists on
the wire (§4 known limits), so a byte-identical replay of the NEWEST fold still
adopts (idempotent re-fold, honest position).

### 10.2 Required recovery sequence

```
socket close / error
        │
        ▼
client.onDisconnect()          // reset TimeSync, group = null, drop ping
        │
        ▼
(consumer) reconnect WebSocket // with backoff — see README
        │
        ▼
client.joinGroup(groupId, …)   // re-establish membership; awaits group_state
        │
        ▼
resume periodic client.pingTime()   // rebuild the time-sync window
```

`SyncPlayClient.onDisconnect()` performs steps 1–3 of §10.1 and then invokes the
optional `onDisconnect` consumer callback (a UI hook, e.g. a "reconnecting…"
banner). It does **not** reconnect, re-join, or schedule any timer.

**Returning host & rejoin credentials — observed facts, not new law.**
Re-election is oldest-member-first on both carriers (§4.4's election path,
§8.4's hub rule), so a host whose connection blips — close vacates the seat,
and the rejoin lands as a NEW member record with a fresh `joined_at`
(`GroupState::addMember()` @ `6437e318`) — sits behind every remaining member
and regains the host seat only if all earlier joiners leave first. There is
no protocol notion of a "previous host" to restore: ordinary-member-forever
is the designed social outcome, not a defect to chase. Credential custody is
the consumer's mirror problem: `@phlix/syncplay` NEVER stores a
`password_hash` — `createGroup`/`joinGroup` stamp it onto the frame and
forget it (no field retains it), and `onDisconnect()` clears the cached group
— so a reconnect path MUST re-supply the hash it obtained at join time
(session-scoped custody is the consumer's to design). Server-side, the
group's gate hash lives exactly as long as the group does: membership churn
never rotates or clears it (§8.2).

**Joiner position catch-up — observed law, OPEN decision.** When a (re)joiner
receives its first `syncplay_group_state`, the position law in effect today is
ADOPTION: playback starts at `group.playback_position` verbatim. That field
carries no as-of `server_time` stamp on either carrier, so no wire-delay
compensation exists to read, and neither this spec nor the library mandates a
seek-to-adjusted-now on join. Convergence after adoption runs through the
machinery already on the wire: later playhead-bearing frames are interpreted
via §5's adjusted-position law, and out-of-tolerance members are trimmed by the
§4.2 rate-limited nudge ("a rate-limited NUDGE — never a seek"). A joiner that
adopts 30 s behind therefore sits ~30 s off for minutes while fully
conformant. Whether the contract should instead REQUIRE a join-time seek to a
§5-adjusted position — and/or stamp `group_state` with an as-of reference and
define a "synced" moment — is an OPEN decision: both halves change wire
meaning and need the server + hub + client cascade plus an owner ruling. Until
that lands, a consumer MAY seek once to its §5-adjusted position after the
first `group_state` and before revealing the player; the current wire permits
that choice and this spec neither requires nor forbids it.

### 10.3 Backoff is a transport (consumer) concern

The reconnect **retry/backoff timer** is owned by the consumer's transport layer,
not by this library (it has no socket and schedules no periodic timers — §10
lead-in). The recommended
exponential-backoff recipe lives in the README ("Reconnect recovery"); this spec
only mandates the ordering in §10.2.
