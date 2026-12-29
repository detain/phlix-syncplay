/**
 * client.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

/**
 * SyncPlayClient — framework-agnostic orchestrator for the SyncPlay protocol.
 *
 * It owns:
 *  - the canonical message framing (encode/decode),
 *  - a {@link TimeSync} instance fed from time_pong responses,
 *  - the current group state derived from server group_state messages,
 *  - the host-only playback command senders (play/pause/seek/queue/host transfer)
 *    plus the `listGroups` request.
 *
 * It has NO dependency on WebSocket, Date, or any framework, and it schedules
 * NO PERIODIC timers. The transport `send` and the clock `now` are injected;
 * the consumer is responsible for opening the socket, calling
 * {@link handleIncoming} on each inbound frame, and scheduling periodic
 * {@link pingTime}/{@link reportPosition}.
 *
 * ONE documented exception (M-SYNCPLAY-09, README "Command repeat policy"):
 * while {@link SyncPlayClient.sendSeek} coalescing is enabled (the default),
 * the client owns at most ONE short ambient `setTimeout` flush timer at a
 * time. {@link SyncPlayClientOptions.seekThrottleMs}: 0 disables it and
 * restores a fully timer-free surface.
 *
 * This is the canonical surface that mobile / windows / tizen wrappers should
 * delegate to instead of re-implementing the protocol (and re-introducing the
 * historical divergences).
 */

import { decodeMessage, encodeMessage, isCanonicalFrame, type NowFn } from './framing.ts';
import {
  PROTOCOL_VERSION,
  SYNCPLAY_MESSAGE_TYPES,
  type ChatBroadcastPayload,
  type ChatPayload,
  type ErrorPayload,
  type GroupCreatePayload,
  type GroupJoinPayload,
  type GroupLeavePayload,
  type GroupListPayload,
  type GroupListResponsePayload,
  type GroupListSummaryRow,
  type GroupStatePayload,
  type HostElectPayload,
  type HostTransferPayload,
  type InfoPayload,
  type PlaybackPausePayload,
  type PlaybackPlayPayload,
  type PlaybackQueueItem,
  type PlaybackQueuePayload,
  type PlaybackSeekPayload,
  type PlaybackState,
  type PlaybackSyncNudge,
  type PlaybackSyncPayload,
  type QueueBroadcastPayload,
  type RawMessage,
  type SyncPlayGroup,
  type SyncPlayMember,
  type SyncPlayMembersWire,
  type SyncPlayOutboundPayloadByType,
  type TimePingPayload,
  type TimePongPayload,
  type TimeSyncPayload,
  type TimeSyncState,
  type TypingPayload,
  type UnknownFrame,
} from './messages.ts';
import {
  MAX_ACCEPTABLE_RTT,
  TimeSync,
  timePingAllowed,
} from './time-sync.ts';

/** A play/pause/seek command surfaced to the consumer for local application. */
export interface PlaybackCommand {
  type: 'play' | 'pause' | 'seek';
  /** Target position in ms (for seek this is `to_position`). */
  position: number;
  /**
   * Server-synchronized timestamp the command was issued at — ALWAYS ms
   * (wire stamps are normalized per carrier; see `SyncPlayClient.serverTimeToMs`).
   */
  serverTime: number;
}

/** Time-sync status surfaced after each accepted sample. */
export interface TimeSyncStatus {
  offset: number;
  latency: number;
  isStable: boolean;
}

/** Why {@link SyncPlayClientOptions.onFrameDropped} fired (CONSOLIDATED m5/m17). */
export type FrameDropReason = 'undecodable' | 'malformed' | 'send-failed';

/**
 * Why {@link SyncPlayClientOptions.onSyncDegraded} fired (S-sp-013, finding
 * syncplay-014). `'rejected_pong'`: the pre-existing class — a matched pong
 * completed the round trip but its sample was REJECTED (the SPEC §5 NTP
 * window, or the pong carries no usable server_time at all; LW-043).
 * `'unanswered_ping'`: the class that used to be silent — a ping round aged
 * out of the §10.1 single-flight slot with NO pong at all (a half-open
 * transport emits neither FIN nor error), {@link
 * UNANSWERED_PING_DEGRADE_THRESHOLD} consecutive rounds in a row.
 */
export type SyncDegradedReason = 'rejected_pong' | 'unanswered_ping';

/**
 * Constructor options. `send` and `now` are required; everything else is an
 * optional callback. `send` receives the RAW message object (already framed);
 * the consumer serializes and writes it to its transport.
 *
 * THROW LAW (CONSOLIDATED m17, review asphp MINOR-5): every callback here is
 * invoked straight — a consumer callback that throws mid-cascade can abort the
 * remaining events for one frame (roster left-events + `onState`) — so
 * callbacks MUST NOT throw. The one transport exception: a `send` throw inside
 * the coalesced-seek TIMER flush cannot surface to any caller (it would be an
 * uncaught `setTimeout` exception), so it is caught there and reported via
 * {@link SyncPlayClientOptions.onFrameDropped} as `'send-failed'`; every other
 * `send` path lets the sink's own throw propagate to the calling method.
 */
export interface SyncPlayClientOptions {
  /** Transport sink. Receives a framed RAW message object. */
  send: (_message: RawMessage) => void;
  /** Clock source (epoch ms). */
  now: NowFn;
  /**
   * The identity this client presents — AND the value the library matches
   * every server-stamped id against. **It MUST be the id the server derives
   * for this authenticated connection — never a fabricated string**
   * (SPEC §9; the coupling review `syncplay__gameux` M5 names as
   * undocumented, M-SYNCPLAY-12).
   *
   * Why two roles collapse into one value: the outbound `member_id` this
   * id stamps on frames is convenience/echo only — a correct server ignores
   * it for identity (phlix-server `SyncPlayManager.php` re-derives
   * everything from `$connection->getUserId()`; e.g. :1080 play, :1132
   * pause, :1178 seek, :1228 queue, :1321 chat, @c904aa4d).
   * But three LOCAL decisions compare this constructor value against
   * SERVER-STAMPED ids: {@link SyncPlayClient.isHost}
   * (`group.host_id === memberId`) and the play/pause/seek echo
   * suppressions (`msg.member_id === memberId` in `handlePlayback` /
   * `handleSeek`). The constructor id and the stamped id are therefore
   * REQUIRED to be the same identity for those decisions to function.
   *
   * What the server stamps, per carrier (both-sides verified):
   *  - Direct `:8097` (server WS + REST): the authenticated user id — the
   *    JWT subject. The create/join acks echo it as `your_id` on
   *    `syncplay_group_state` (`SyncPlayManager.php:1853`, `:1909` @c904aa4d —
   *    `$connection->getUserId()`, @c904aa4d); REST mutations set
   *    `$memberId = $userId` from `$request->userId`
   *    (`SyncPlayController.php:173`, `:267`, `:305` @c904aa4d — S289
   *    "identity is the authenticated JWT subject ONLY"); rebroadcast
   *    commands carry the same derived sender id
   *    (`SyncPlayManager.php:1108-1117` play, `:1206-1211` seek, @c904aa4d).
   *    The consumer knows this id BEFORE dialing — it is what the login /
   *    auth layer holds.
   *  - Hub relay `:8804`: a hub-generated PER-CONNECTION uuid
   *    (phlix-hub `SyncPlayRelayWorker.php:694` @8913ae11, `generateClientId()`
   *    `:2766-2779` @8913ae11), surfaced as `your_id` on the join ack
   *    (`:2059-2061`) and used as `member_id`/`host_id` on every later
   *    frame (`:1954` host_id, `:2186` member_id). It is NOT knowable
   *    before the first `group_state` —
   *    adopt it from `onState`'s `yourId` (the mobile wrapper reconciles
   *    exactly this way: `your_id` is "authoritative for host comparisons",
   *    ctor id is "only the pre-join placeholder claim" — phlix-mobile-client
   *    `src/syncplay/SyncPlayService.ts`, audit H4). On this carrier the
   *    ctor value cannot match the stamped id by construction: until the
   *    adopted id is installed — via {@link SyncPlayClient.adoptServerIdentity}
   *    (S-syncplay-03: driven from {@link SyncPlayClientOptions.onIdentityMismatch},
   *    the seam replacing the rebuild-the-client workaround every platform
   *    hand-rolled), by rebuilding the client, or host UX gated on
   *    `group.host_id === yourId` from `onState` — `isHost()` and the
   *    suppressions below are inert — that is the documented cost, not a
   *    silent one.
   *
   * Mismatch failure UX — the estate's "dead-host bug", named precisely
   * (mobile shipped a fabricated `memberId: 'mobile_*'` for exactly this):
   *  1. `isHost()` is permanently FALSE even when this connection IS the
   *     host: host-only controls in the UI go inert, although the server
   *     (authorizing by connection, SPEC §9 item 2) would accept every
   *     command the library sends regardless.
   *  2. Self-echo suppression goes dead the OTHER way: the host's own
   *     echoed play/pause/seek frames arrive stamped with the SERVER id,
   *     fail the `=== memberId` test, and are applied a SECOND time as if
   *     they came from a peer (double-apply loops). A mismatched member
   *     likewise sees its own commands echo as foreign.
   */
  memberId: string;
  /**
   * This client's display name (sent on create/join). Defaults to `'Host'`
   * when omitted (changed from `'User'`, owner ruling 2026-11-13; it applies
   * to joiners too, so pass a real name when joining).
   */
  memberName?: string;

  /**
   * Command-repeat protection for {@link SyncPlayClient.sendSeek} — a
   * leading + trailing COALESCING throttle window in ms
   * (M-SYNCPLAY-09, review `syncplay__gameux` M2).
   *
   * Why the library owns this: the server absorbs ZERO key-repeat spam — its
   * only WebSocket limiter guards the CONNECT handshake (30/60s, phlix-server
   * `RateLimitProfiles.php::WS_CONNECT`), its `JoinPasswordThrottle` guards
   * wrong group passwords only, and its `queue_limit_exceeded`
   * (`SyncPlayManager.php:1256` @84e55800) caps media-QUEUE depth, not command rate —
   * while `handleSeek` rebroadcasts EVERY `syncplay_playback_seek` frame to
   * the whole group (`SyncPlayManager.php:1182` @84e55800). A TV remote key-repeats at
   * 10–30 events/s, so each un-coalesced hold = 10-30 full player seeks
   * (HLS segment reload, buffer stall) per second on every screen in the room.
   *
   * Semantics (default 250 ms): the FIRST call of a burst dispatches
   * SYNCHRONOUSLY (leading edge — single-press UX stays byte-identical to the
   * unthrottled path, so every existing consumer call pattern keeps working
   * unchanged); repeats within the window are merged LATEST-WINS (an
   * intermediate seek target is meaningless — only the last position matters),
   * and at most ONE trailing frame carrying the last target flushes when the
   * window closes. A sustained hold is capped at one frame per window.
   *
   * S-sp-031 (finding syncplay-038): the trailing flush carries two DROP
   * laws, so "at most one" — a coalesced seek is an intent with an expiry,
   * not a promise. (1) SUPERSESSION: an accepted `syncplay_group_state`
   * whose folded `playback_position` has reached or passed the pending
   * target (from the target's direction — backward seeks included) cancels
   * the window; the room already got there, shipping would drag it back.
   * (2) AGE: a flush that fires more than one window plus 2000 ms of timer
   * grace after the pending target's last merge is DROPPED, not sent — the
   * classic shape is a background-tab clamp or device suspend holding the
   * one owned timer until the viewer has long moved on (the ghost-seek).
   * Both drops are silent (no `onFrameDropped`: the frame never existed,
   * same posture as the leave/disconnect cancel) and lawful: the leading
   * edge of any NEW intent after them dispatches normally. `0` disables
   * coalescing entirely — and with it both laws, since nothing is ever
   * pending.
   *
   * `0` is the documented escape hatch: pure passthrough — every call
   * dispatches synchronously and this library schedules no timers at all.
   * Negative or non-finite values throw a `TypeError` at construction
   * (parse-don't-validate at the options boundary). Must be a finite number
   * in [0, 2147483647].
   */
  seekThrottleMs?: number;

  /**
   * Every accepted `syncplay_group_state` (create/join ack and each later
   * state broadcast). `yourId` is the payload's `your_id` — the identity
   * THE SERVER stamped for THIS authenticated connection (SPEC §9; per
   * carrier see {@link SyncPlayClientOptions.memberId}). The library
   * SURFACES it and reconciles nothing (the ctor id is immutable by
   * design): consumers MUST compare `yourId === getMemberId()` and treat a
   * mismatch as the ghost-identity class documented on
   * {@link SyncPlayClientOptions.memberId} — `undefined` only on hand-built
   * frames that omitted the field; real producers always stamp it
   * (phlix-server `SyncPlayManager.php:1939`/`:1995` @ `262f01d3`, phlix-hub
   * `SyncPlayRelayWorker.php:2251-2256` @ `65a0bc9d`).
   *
   * phlix-syncplay-008: the delivered group is the library's STORED object —
   * `===` what `getGroup()` returns and frozen at the store (scope named on
   * {@link SyncPlayClient.freezeGroup}): safe to keep and read, writes throw
   * (strict-mode consumers) or are ignored (legacy sloppy scripts), never
   * silently corrupt the model the next fold diffs against.
   *
   * S-syncplay-03: the hand-rolled `yourId === getMemberId()` compare this
   * docblock used to be the ONLY mismatch surface now has a dedicated sibling
   * hook — {@link SyncPlayClientOptions.onIdentityMismatch} (observe) plus
   * {@link SyncPlayClient.adoptServerIdentity} (enforce).
   */
  onState?: (_group: SyncPlayGroup, yourId: string | undefined) => void;
  /**
   * S-syncplay-03 (finding phlix-syncplay-003, High): an accepted
   * `syncplay_group_state` carried a `your_id` — the identity THE SERVER
   * stamped for THIS connection (SPEC §9) — that CONTRADICTS the id this
   * client currently holds. Fires per contradicting frame with the
   * server-stamped id first and the client-held id second, AFTER that frame's
   * {@link SyncPlayClientOptions.onState} delivery (the c14
   * onNudge-after-onPlaybackSync ordering precedent; a throwing `onState`
   * short-circuits it — THROW LAW, class header).
   *
   * WHY: the ctor `memberId` MUST equal the stamped identity for `isHost()`
   * and the echo suppressions to function (SPEC §9.2). The hub relay `:8804`
   * stamps a per-connection uuid that is unknowable before the first frame,
   * and a fabricated direct-`:8097` id (mobile's `memberId: 'mobile_*'`
   * class) makes `isHost()` permanently false and self-echo double-apply.
   * Pre-seam the contradiction surfaced only as the raw `yourId` argument —
   * enforcement was a hand-rolled compare on every platform, which is exactly
   * how it went missing. The seam splits the two halves:
   *  - OBSERVE: this hook names the contradiction without acting on it;
   *  - ENFORCE: {@link SyncPlayClient.adoptServerIdentity} from this handler
   *    installs the server-stamped id (SPEC §9.2's consumer-adopts-it path,
   *    first-class), or rebuild the client, or keep the ghost id by choice.
   *
   * The library NEVER self-adopts: a contradicting `your_id` changes no state
   * until the consumer acts (SPEC §9.2 — "the consumer adopts it"; silently
   * rewriting on first sight would mask the ghost-identity class instead of
   * naming it). Absent by default — existing consumers and option shapes are
   * untouched; a non-string or missing `your_id` is not a contradiction
   * (`undefined` only on hand-built frames, real producers always stamp —
   * nothing to compare against nothing).
   */
  onIdentityMismatch?: (_serverYourId: string, _clientMemberId: string) => void;
  onSync?: (_status: TimeSyncStatus) => void;
  /**
   * Sync degraded — two trigger classes, one event-additive surface
   * (S-sp-013, finding syncplay-014).
   *
   * `'rejected_pong'` (the original class): a matched pong completed its
   * round trip but the sample was REJECTED — by the NTP window (`rtt < 0 ||
   * rtt > MAX_ACCEPTABLE_RTT`, SPEC §5), or because the pong carries no
   * usable server_time at all; absent or non-finite t2 measures nothing and
   * counts as a rejection too (LW-043, review `syncplay__asphp` #3; it used
   * to return in silence). Pre-fix every rejection was silent: a distant
   * member (cellular / intercontinental RTT against a home server, realistic
   * at `MAX_ACCEPTABLE_RTT = 1000`) watched `isStable()` sit `false` forever
   * with no signal to explain it (W-min124 M-SYNCPLAY-14, review
   * `syncplay__gameux` m3). Fires per rejection with the CURRENT
   * consecutive-rejection streak.
   *
   * `'unanswered_ping'` (the new trigger condition): a ping round AGED OUT
   * of the §10.1 single-flight slot with NO pong ever arriving — the silent
   * partition: a half-open transport emits neither FIN nor error, so the
   * slot freed via {@link timePingAllowed} and the client kept serving the
   * last group state confidently with ZERO events. The FIRST
   * {@link UNANSWERED_PING_DEGRADE_THRESHOLD} consecutive aged-out rounds are
   * silent exactly as before (the aging escape itself is unchanged law); on
   * the Nth the streak N fires ONCE with this reason — not per round — and
   * the streak then holds until a pong ANSWERS the outstanding round (even
   * a refused or rejected one — an answer proves the peer is talking; a
   * straggler from another round or generation is not an answer) or a
   * sanctioned reset. A consumer
   * that wants to poll instead of subscribe reads
   * `getTimeSync().getSampleAgeMs()` — ms since the last ACCEPTED sample,
   * `null` with none (README "Time sync").
   *
   * Both classes share the reset law: any accepted sample resets the streak
   * to 0 and fires nothing, and {@link SyncPlayClient.onDisconnect} resets it
   * as well — the streak is per-connection measurement history (LW-043): the
   * fresh connection after a reconnect starts honest at zero.
   * {@link SyncPlayClient.destroy} does NOT reset it (every reader sits
   * behind the terminal latch, so a reset there would be unreadable). The
   * library deliberately picks no rejection "degraded" threshold — after N
   * rejections is consumer policy (spinner copy, retry pacing, transport
   * hint); the N for the unanswered class is the shipped
   * {@link UNANSWERED_PING_DEGRADE_THRESHOLD}. The `reason` is the THIRD,
   * optional parameter: a pre-S-sp-013 one-arg listener keeps compiling and
   * keeps receiving the streak — it just cannot tell the classes apart.
   * Observes what was already true at the boundary; changes no sync math and
   * no pacing law.
   */
  onSyncDegraded?: (
    _consecutiveRejections: number,
    _reason?: SyncDegradedReason,
  ) => void;
  onPlaybackCommand?: (_command: PlaybackCommand) => void;
  onMemberJoined?: (_member: { id: string; name: string }) => void;
  /**
   * A member that was in the cached roster of the SAME room is absent from the
   * `group_state` roster just folded (W-min124 M-SYNCPLAY-16, review
   * `syncplay__gameux` m5). Symmetric counterpart of {@link onMemberJoined},
   * closing the "Sam left the party" gap embedders previously hand-rolled with
   * their own set diffs on four platforms. SPEC §6 wire law: a plain leave
   * emits no dedicated frame — membership changes ride the next
   * `syncplay_group_state` — so this diff IS the leave signal, and the
   * join half is deliberately NOT diffed here (joins already arrive as INFO
   * frames; diffing them too would double-announce the same member).
   * Room switches fire nothing: the old roster belonged to the room being
   * left, not to this one.
   */
  onMemberLeft?: (_member: { id: string; name: string }) => void;
  /**
   * The group host changed (`syncplay_host_elect`). Firing law
   * (S-syncplay-41, finding phlix-syncplay-052): announced only on a
   * REAL transition — a `host_elect` re-announcing the already-cached
   * `host_id` (the duplicate-replay class: the wire has no frame-dedupe
   * field, §4 known limits) is a whole no-op, no callback and no store
   * write. The roster-eviction branch keeps its fire, and the ungrouped
   * named exception (LW-047) announces with no cached group to compare
   * against. See `handleHostElect`.
   */
  onHostChanged?: (_newHostId: string | null) => void;
  /**
   * A server error frame. `_details` carries the frame's optional `details`
   * object verbatim (CONSOLIDATED m9, review casualgamer Minor 7 — the
   * structured "by how much / what limit" context used to die at this
   * boundary). `undefined` when the frame carried none or the value was not a
   * plain object (drop-the-garbage law; an array reads as garbage).
   * `_code` is typed `string` on the wire-tolerance law (see
   * `ErrorPayload.error_code`); the advertised names are the
   * {@link SyncPlayErrorCode} union re-exported from `messages.ts`
   * (LW-081) — consumers may narrow with it, but `handleError`'s `'UNKNOWN'`
   * fallback sentinel stays outside the union by design.
   *
   * The union mixes TWO casing dialects: the legacy SCREAMING names (the
   * legacy 12 lead with `NOT_AUTHENTICATED`/`NOT_IN_GROUP`/`NOT_HOST`) and the
   * dotted twins — 12 + 8 = 20 names measured at `#v0.5.9` (`messages.ts`
   * lineage, pinned by `test/errorCodeUnion.test.ts`). An exhaustive switch
   * covers both; a dotted/snake-only expectation is the surprise, not the
   * wire (phlix-syncplay-042).
   */
  onError?: (
    _code: string,
    _message: string,
    _details?: Record<string, unknown>,
  ) => void;
  onInfo?: (_message: string) => void;
  /** A member started or stopped typing (`TYPING` in `SYNCPLAY_MESSAGE_TYPES`
   *  — wire value `syncplay_typing`; the phlix-server constant is
   *  `Messages::TYPE_CHAT_TYPING`).
   *  Unlike chat, this fan-out EXCLUDES the sender on both carriers (phlix-server
   *  `SyncPlayManager.php:1377-1380` @84e55800 passes `[$memberId]`; hub
   *  `SyncPlayRelayWorker.php:1825-1828` @f85f48ec passes `$client->clientId`), so your own
   *  indicator never echoes back here. */
  onMemberTyping?: (_memberId: string, isTyping: boolean) => void;
  /**
   * A chat message from a group member (TYPE_CHAT_MESSAGE / syncplay_chat),
   * delivered per the PRODUCER BYTES of the broadcast — wire sites, the S289
   * identity law and the silent-blank rule are documented on
   * {@link ChatBroadcastPayload}. (M-SYNCPLAY-11: before this callback existed
   * the frame hit a silent-ignore arm, so the library shipped "Bob is
   * typing…" without any way for Bob's message to arrive through the public
   * API.)
   *
   * SELF-ECHO ARRIVES — this is wire law, not a leak: both carriers fan chat
   * out INCLUDING the sender (server `broadcastToGroup` default
   * `$excludeIds = []`, `SyncPlayManager.php:1932` @84e55800, chat call passes none
   * :1323 @84e55800; hub call omits the exclusion, `SyncPlayRelayWorker.php:1795` @f85f48ec).
   * The library deliberately does NOT suppress the echo here: command-echo
   * suppression keys on ctor-`memberId` vs stamped id, and that identity is
   * UNRECONCILED (SPEC §9; the review-M5 class — a fabricated ctor id would
   * make a peer's message look like your echo, or your echo look foreign).
   * An {@link SyncPlayClient.adoptServerIdentity} seam-adoption reconciles
   * it for the COMMAND arms but changes nothing here: chat stays echo-live
   * by carrier wire law regardless (the paragraph above).
   * Consumers render chat from THIS callback only (do not also locally
   * append on {@link SyncPlayClient.sendChat}) and are correct on both
   * carriers by construction.
   *
   * `_timestampMs` is the envelope `timestamp` — the server's send time,
   * authoritative MILLISECONDS on both carriers (S417;
   * `Messages.php:924-927` @84e55800, `SyncPlayRelayWorker.php:1230` @f85f48ec). `undefined` on
   * hand-built frames that omitted it AND on stamps that fail the shared
   * sane-stamp law ({@link SyncPlayClient.serverTimeOrNow}'s finite AND ≥1000
   * AND LW-050-window core, phlix-syncplay-049 — a forged epoch-zero or
   * uptime-magnitude value reads as no trustworthy stamp; a seconds-form
   * forged stamp is promoted ×1000 at the decode boundary); the library never
   * fabricates a send time.
   */
  onChat?: (
    _memberId: string,
    memberName: string,
    message: string,
    _timestampMs?: number,
  ) => void;
  /**
   * The group host transferred to another member (TYPE_HOST_TRANSFER /
   * syncplay_host_transfer). DEFENSIVE-ONLY arm: §3 types the frame
   * client → server, and no live producer emits it inbound — the server's
   * `handleHostTransfer` AND the hub's `handleCanonicalHostTransfer` both
   * answer with a broadcast `syncplay_group_state` (the new host rides
   * `group.host_id` into `onState`). The handler is kept in case a producer
   * ever appears; build transfer UX on `onState` — `syncplay_host_elect` /
   * `onHostChanged` fires only on host DEPARTURE (SPEC §3/§4.4/§6).
   */
  onHostTransfer?: (_currentHostId: string, _newHostId: string) => void;
  /**
   * Periodic playback position sync from a group member (TYPE_PLAYBACK_SYNC /
   * syncplay_playback_sync). Includes this client's own echo when it is the host
   * (the server re-broadcasts the host's frame to every member — the host
   * re-anchor source, see handlePlaybackSync).
   *
   * `_serverTime` is ALWAYS milliseconds: the wire mixes units per carrier
   * (`:8097` stamps UNIX seconds, the hub relay stamps ms) and the decode
   * boundary normalizes via `SyncPlayClient.serverTimeToMs` (SPEC §4/§8.4).
   *
   * `nudge` (M-SYNCPLAY-08) is the S446 soft-desync correction object riding
   * the SAME frame family: defined only on the directed out-of-sync frame the
   * `:8097` server unicasts to the drifting member (phlix-server
   * `SyncPlayManager.php:1569-1585` @84e55800 — its own echo and every hub-relay frame
   * leave it `undefined`, absent ≠ zeroed, SPEC §4.2/§8.4). Directed means
   * ADDRESSED: the emitter stamps the frame with the recipient's own id
   * (:1570), and the boundary re-checks it — a `nudge` riding a frame whose
   * `member_id` is NOT this client's is dropped whole (syncplay-005), so the
   * argument is `undefined` there exactly as it is on an echo. On a directed
   * frame `_memberId` is THIS client's id and the four state args carry the
   * same authoritative group state as the echo; apply `nudge.suggested_rate`
   * instead of seeking (the server's "nudge, never seek" policy).
   *
   * Implementing the policy on this callback is possible but was
   * demonstrably MISSABLE (phlix-syncplay-017: both adopted consumers bound
   * fewer than five parameters and collapsed the nudge away). Bind
   * {@link SyncPlayClientOptions.onNudge} instead for the rate correction —
   * it is the dedicated, un-missable surface; this 5th argument stays for
   * the M-SYNCPLAY-08 frame-family delivery law.
   */
  onPlaybackSync?: (
    _memberId: string,
    position: number,
    isPlaying: boolean,
    _serverTime: number,
    nudge?: PlaybackSyncNudge,
  ) => void;
  /**
   * S446 rate-policy delivery, dedicated hook (phlix-syncplay-017): fires
   * ONLY when a `syncplay_playback_sync` frame carried a `nudge` object —
   * the directed out-of-sync correction the `:8097` server unicasts to the
   * drifting member (`SyncPlayManager.php:1569-1585` @84e55800). The group echo and
   * every hub-relay frame carry no nudge and fire NOTHING here (absent ≠
   * zeroed, SPEC §4/§8.4).
   *
   * WHY A SECOND SURFACE: one five-positional-arg callback serving both
   * "state report (usually ignored)" and "act-now policy" lost the policy
   * half in adoption — positional arity collapse. A NAMED option makes
   * ignoring the correction a visible, deliberate omission. Apply
   * `nudge.suggested_rate` as the server's "nudge, never seek" policy
   * (`GroupState.php:39` @84e55800) commands — do NOT seek in response.
   *
   * `_memberId` is the frame's `member_id`: per wire law the DRIFTING
   * MEMBER's own id on a directed frame (recipient is the one nudged,
   * `SyncPlayManager.php:1570` @84e55800). The boundary enforces that
   * addressing (syncplay-005): a `nudge` riding a frame stamped with ANY
   * OTHER id fires NOTHING here — the policy is addressed to one member, and
   * a carrier that mis-fans a directed frame must not put the whole room on
   * a foreign member's rate correction. `_nudge` is the SAME normalized object
   * delivered as the 5th {@link onPlaybackSync} argument (per-field
   * narrowing, every field optional). Ordering: fires after
   * `onPlaybackSync` for the same frame; like every callback here it is
   * invoked straight (THROW LAW, class header) — an `onPlaybackSync` that
   * throws short-circuits it, and a refused frame
   * ({@link onFrameDropped} `'malformed'`) never reaches either hook.
   */
  onNudge?: (_memberId: string, _nudge: PlaybackSyncNudge) => void;
  /**
   * Advisory server sync-state snapshot (TYPE_TIME_SYNC / syncplay_time_sync):
   * the server's UNICAST reply to a `syncplay_time_sync` request. Units are
   * named per-field — `serverTimeSec` is UNIX seconds (the `:8097` seconds
   * quirk), `offsetMs`/`latencyMs` are ms. Server wire truth:
   * `SyncPlayManager.php:1650-1658` @bc3b9b33. The pre-fix `(serverTime, clientTime)`
   * signature modeled a fabricated frame: the live wire carries no
   * `client_time`, so consumers silently received a defaulted `0`.
   */
  onTimeSync?: (_state: TimeSyncState) => void;
  /**
   * Group list enumeration reply (TYPE_GROUP_LIST / syncplay_group_list).
   * Rows carry the LIVE producer summary shape — `id`/`name`/`member_count`/
   * `has_password`/`current_media`/`is_playing` (SPEC §4 group_list reply;
   * `GroupListSummaryRow`). The previous invented `{group_id, group_name}`
   * spelling matched no wire byte and handed consumers silent `''`s.
   */
  onGroupList?: (_groups: GroupListSummaryRow[]) => void;
  /**
   * The group's playback queue was REPLACED wholesale
   * (PLAYBACK_QUEUE / syncplay_playback_queue broadcast). Producer bytes and
   * the per-carrier item law (`:8097` full four-field items vs hub-relay
   * items narrowed to `media_id` + `media_info`) are documented on
   * {@link QueueBroadcastPayload}. (M-SYNCPLAY-11: the frame used to hit a
   * silent-ignore arm although SPEC §4 promised "verbatim getState()" queue
   * currency — and the server does NOT rebroadcast `group_state` after a
   * queue update (`SyncPlayManager.php:1271-1278` @84e55800 broadcasts + publishes an
   * internal HTTP snapshot only), so before this callback a next-up UI had
   * either to re-poll or to sniff raw frames around `handleIncoming` — the
   * divergence economy this package exists to abolish.)
   *
   * Delivery model (host-change precedent, `handleHostElect`): the library
   * folds the new queue into the cached group — `getGroup().queue` stays
   * true afterwards — and fires THIS callback; it does NOT re-fire
   * `onState`, because the group identity/members did not change. A cleared
   * queue arrives as `[]` (the producers emit the key always, possibly
   * empty); `[]` and "no frame" are never conflated. Fan-out includes the
   * host, so the sender sees its own accepted update (no suppression — the
   * onChat rationale applies verbatim). Refusals never reach here: an
   * over-cap or non-host submission is answered with an error frame
   * (`syncplay.queue_limit_exceeded` :1253-1263 / `NOT_HOST` :1219, hub
   * `SyncPlayRelayWorker.php:1707` @f85f48ec / overflow :1748-1757) and arrives via `onError`, with the
   * live queue left UNTOUCHED.
   */
  onQueueChanged?: (_queue: PlaybackQueueItem[]) => void;
  /**
   * Extension point for non-SyncPlay vocabulary. This library owns ONLY the 19
   * canonical `syncplay_*` types; frames whose type is NOT one of them (e.g.
   * the hub relay's `pending_command`) reach this hook — untouched, no
   * validation, no mutation. The hook ALSO carries the four canonical types
   * that have no inbound case in the dispatcher — `syncplay_group_create`,
   * `syncplay_group_join`, `syncplay_group_leave`, `syncplay_time_ping`:
   * neither carrier emits them inbound, but echoes or off-dialect frames
   * arriving with one of these types are surfaced here as unknown-to-this-
   * client instead of dropped (the default-arm law in `handleIncoming`). The
   * two canonical types that used to be named here as "carried but not
   * orchestrated" — syncplay_chat, syncplay_playback_queue — are ORCHESTRATED
   * since M-SYNCPLAY-11 (they fire {@link SyncPlayClientOptions.onChat} /
   * {@link SyncPlayClientOptions.onQueueChanged}); they still NEVER reach this
   * hook. Consumers route non-SyncPlay vocabulary through it and the library
   * stays protocol-pure.
   */
  onUnknownFrame?: (_frame: UnknownFrame) => void;
  /**
   * CONSOLIDATED m5 (review casualgamer Minor 2): inbound frames the decoder
   * rejects or a handler refuses for garbage fire here instead of vanishing —
   * the "your play didn't start and nothing says so" class.
   *  - `'undecodable'` — {@link decodeMessage} returned null (bad JSON,
   *    non-object, missing string `type`); `_frame` is the raw inbound value —
   *    the attacker-chosen bytes themselves: **untrusted** input, sanitize
   *    before logging or rendering (injection/ANSI-escape class) on that arm
   *    (phlix-syncplay-058).
   *  - `'malformed'` — a canonical frame a handler refused for garbage
   *    (missing/non-finite/negative position, non-string ids, non-object
   *    `group`, non-array `queue`/`groups`) or an unimplementable
   *    `protocol_version` — non-integer or above what this decoder
   *    implements (LW-049; absent/stale integers fall through like the
   *    server's arms do); `_frame` is the decoded message.
   *  - `'send-failed'` — the coalesced-seek timer flush threw at the
   *    consumer `send` sink (browser throws on a CLOSED socket mid-window;
   *    CONSOLIDATED m17); `_frame` is null (the wire frame was never built).
   * Protocol drops BY DESIGN (late/mismatched `time_pong`, self-echo
   * suppression, room-change seek cancellation) do NOT fire here — this hook
   * observes garbage, not law.
   */
  onFrameDropped?: (_reason: FrameDropReason, _frame: unknown) => void;
  /**
   * Invoked by {@link SyncPlayClient.onDisconnect} after the client's transient
   * state has been cleared, so the consumer can update its UI (e.g. show a
   * "reconnecting…" indicator). This library owns no socket; the consumer calls
   * {@link SyncPlayClient.onDisconnect} from its transport's close/error path.
   */
  onDisconnect?: () => void;
}

/**
 * Default {@link SyncPlayClientOptions.seekThrottleMs} window (M-SYNCPLAY-09).
 * 250 ms caps a held TV-remote seek at 4 frames/s — comfortably below the
 * 10–30 events/s raw key-repeat rate, comfortably above human single-intent
 * spacing — while the leading edge keeps the first press felt instant.
 */
const DEFAULT_SEEK_THROTTLE_MS = 250;

/**
 * S-sp-031 (finding syncplay-038): grace riding on top of the coalescing
 * window in the trailing-seek AGE law. A flush firing within
 * `seekThrottleMs + this` of the pending target's merge stamp is ON TIME —
 * ordinary `setTimeout` lateness is milliseconds, and the age law must not
 * convict it. What it does convict is a throttled clock: a background-tab
 * clamp or a device suspend defers the one owned timer by SECONDS (the
 * README's "Command repeat policy" section already warns consumers about
 * browser timer clamping for their own cadence timers), so the trailing
 * seek of a burst can fire minutes
 * after the viewer let go — the ghost-seek class. 2000 ms is the estate's
 * established clock-jitter magnitude (`STATE_STAMP_CLOCK_STEP_TOLERANCE_MS`
 * below, server SyncPlayManager's own repair-loop tolerance); anything
 * older than a full window plus this grace is an intent the room has
 * outlived, and it is dropped rather than shipped.
 */
const SEEK_STALE_GRACE_MS = 2000;

/**
 * S-sp-013 (finding syncplay-014): how many CONSECUTIVE aged-out unanswered
 * ping rounds declare the sync path degraded. The §10.1 single-flight law
 * frees a ping's slot after `MAX_ACCEPTABLE_RTT` (1000 ms) with no pong —
 * the aging escape that keeps a lost pong from wedging sync. A single
 * unanswered round is ordinary loss; a half-open transport (no FIN, no
 * error — the silent partition) starves the estimator forever, and before
 * this step it did so with ZERO events: `onSyncDegraded` only ever heard
 * about matched-but-rejected pongs. Two consecutive losses is the estate's
 * minimal "this is not one dropped packet" verdict — one more round than
 * the M-SYNCPLAY-13 escape itself needs to prove the peer stopped talking,
 * and cheap enough that a consumer's degraded UI flips inside a couple of
 * cadences, not minutes. The count is per-connection measurement history
 * like the rejection streak it rides: {@link SyncPlayClient.onDisconnect}
 * resets it, an answering pong (even a refused one) resets it.
 */
const UNANSWERED_PING_DEGRADE_THRESHOLD = 2;

/**
 * S-syncplay-25 (finding phlix-syncplay-030): clock-step tolerance for the
 * opportunistic monotonic-stamp guard on `group_state` folds. A fold is
 * refused as stale only when it sits MORE than this far below the last
 * adopted stamp. 2000 ms is the estate's own repair-loop magnitude (server
 * SyncPlayManager: "the 2000 ms tolerance loop is the repair path") and
 * covers an NTP step or VM clock rescale; a genuine relay replay is an
 * arbitrarily-old frame, so anything past the tolerance is convicted. The
 * watermark FOLLOWS an adopted stamp in both directions, so a sustained
 * clock step moves the guard with the clock instead of freezing the room.
 */
const STATE_STAMP_CLOCK_STEP_TOLERANCE_MS = 2000;

/**
 * phlix-syncplay-001 (S-sp-001): upper edge of the epoch-MS trust window in
 * {@link SyncPlayClient.saneServerStamp}. The arm used to be open-ended above
 * (`raw >= 1e12`), so a forged future stamp (`1e308`) read as plausible and
 * was adopted verbatim as the `group_state` fold watermark — and that
 * watermark survives `leaveGroup()`/`onDisconnect()` on purpose (SPEC §10.1),
 * so every honest epoch-ms frame after it sat >2000 ms BELOW it and the whole
 * room was refused as 'malformed' forever: one hostile carrier frame killed
 * the room for that client.
 *
 * 4e12 ms is 2096-11 — deliberately the SAME instant the seconds arm already
 * refuses at (`4e9` s × 1000), so both trusted windows now share one upper
 * edge. Both live producers stamp wall-clock ms (phlix-server
 * `Messages::frame()` microtime-ms ≈1.77e12 in 2026, phlix-hub
 * `SyncPlayRelayWorker::canonicalFrame()` `Clock::unixMs()`), so honest bytes
 * keep ~70 years of headroom and nothing they emit changes. Deliberately
 * absolute, not estimate-relative, same discipline as the rest of the stamp
 * windows.
 */
const SERVER_STAMP_MS_CEILING = 4e12;

/**
 * phlix-syncplay-046 (S-sp-033): magnitude ceiling for the `time_sync`
 * advisory's `offset_ms`. FINITE is not DOMAIN — the law the nudge numerics
 * learned in CONSOLIDATED m2.
 *
 * This is a CHOSEN guard band, not a number the stamp-trust windows make
 * unreachable (round-1 MINOR-1). The windows bound a stamp, never a
 * difference: the producer's own mirror — `phlix-server`
 * `SyncPlayManager::clientTimeToMs()` — believes a client stamp anywhere in
 * `[1e12, 2e13)` ms, so an apparent offset of `1.76e12 − 2e13 ≈ −1.82e13` IS
 * arithmetically reachable from stamps the server trusts (a device clock set
 * past ~2152) — and that reach SURVIVES S-sp-001 narrowing this library's own
 * epoch-ms arm to `[1e12, 4e12)`, because the offset is computed server-side
 * from the SERVER's window, not ours. The guard sits below that
 * on purpose: a reading of that size means the member's wall clock is set
 * centuries off, and no consumer can apply a "server is ahead by 300 years"
 * advisory as an ms offset — the row is refused as unusable rather than
 * forwarded as real ms. What the band must never convict is the honest
 * magnitude: a device frozen at the epoch talking to a 2026 server is
 * ~1.76e12 ms and an NTP correction is seconds, both far inside 4e12, while
 * the report's `1e18` has no producer on either carrier. Deliberately
 * absolute, not estimate-relative, same discipline as the stamp windows.
 */
const TIME_SYNC_OFFSET_CEILING_MS = 4e12;

/**
 * phlix-syncplay-046 (S-sp-033, round-1 MAJOR-1): the COARSE magnitude guard
 * the `time_sync` advisory's `drift_rate` must sit inside to be forwarded.
 *
 * These are deliberately NOT `DRIFT_RATE_MIN` / `DRIFT_RATE_MAX` (exported from
 * `./time-sync`, and no longer imported here for exactly this reason).
 * That ±1% band is the clamp THIS library's own estimator puts on its computed
 * rate (`time-sync.ts:383`), and the advisory's producer never passes through
 * it: `phlix-server` `TimeSync.php::updateDriftRate()` (`:317`) computes
 * `1.0 + DRIFT_CORRECTION_FACTOR * driftRate / 1000` with no `min`/`max`
 * anywhere on the property (SPEC §7 "Server clamp asymmetry", finding
 * phlix-syncplay-019) and hands it straight to `getStatus()['drift_rate']`.
 * Nor is the live answer a constant any more: `d08ceb3e` wired the per-member
 * estimator into the ping path (`SyncPlayManager::observeClientClock`), so the
 * SPEC §4.5 "never-fed constants" premise is superseded and honest bytes reach
 * the wire. The band is therefore what that unclamped slope emits in the real
 * world, with room: `0.5` admits a window slope of −5000 ms per second and
 * `2.0` admits +10000 ms per second, so a member whose clock is corrected by 5
 * s after a suspend — at this library's own `PING_INTERVAL_MS = 30000` cadence,
 * `1 + 0.1 * (−5000/30) / 1000 = 0.983` — keeps its advisory instead of being
 * dropped as `'malformed'` for the ~2.5 min the server's 5-sample window takes
 * to roll the step off (which is exactly when the consumer most needs the
 * server's view). Coarse by design: a step so large the rate itself stops
 * being a usable clock factor (e.g. −11, an hour-long jump) is refused whole,
 * and the member's own §5 ping/pong estimator remains the measurement path.
 */
const ADVISORY_DRIFT_RATE_MIN = 0.5;
const ADVISORY_DRIFT_RATE_MAX = 2.0;

/**
 * S-sp-017 (finding syncplay-042): protocol cardinality ceilings for the
 * inbound collection folds. The SERVER's numbers (phlix-server
 * `GroupState.php` `MAX_MEMBERS = 50` / `MAX_QUEUE_SIZE = 1000`,
 * `SyncPlayManager.php` `MAX_GROUPS = 100`) are POLICY, not a protocol
 * guarantee — and this library also consumes hub-relay feeds, where the
 * ceiling is whatever the carrier forwarded. Without a wire-side guard a
 * hostile 100-MB frame makes `normalizeMembers` / `normalizeQueue` /
 * `handleGroupList` map every row unbounded (allocation DoS only — the
 * folds themselves stay linear). Each ceiling sits far ABOVE every policy
 * cap on its carrier, so a healthy producer can never trip it; when one
 * DOES fire the frame is refused whole (the same whole-frame lane as the
 * shape gates, `onFrameDropped('malformed')`) and the firing is logged —
 * disclosure, not a silent trim, so a mis-set ceiling is observable in the
 * field instead of eating rows. Exported so consumers can re-pin against
 * the named values (law change = minor bump).
 */
export const MAX_MEMBERS_PER_FRAME = 256;
/** @see MAX_MEMBERS_PER_FRAME — caps `group_state.group.queue` and the `playback_queue` broadcast list. */
export const MAX_QUEUE_ITEMS_PER_FRAME = 2048;
/** @see MAX_MEMBERS_PER_FRAME — caps the `group_list` reply row count. */
export const MAX_GROUP_LIST_ROWS = 512;

export class SyncPlayClient {
  private readonly send: (_message: RawMessage) => void;
  private readonly now: NowFn;
  /**
   * This client's CURRENT identity — the ctor `memberId` unless a consumer
   * replaced it through {@link SyncPlayClient.adoptServerIdentity}
   * (S-syncplay-03). NOT readonly: the seam exists because a ghost ctor id
   * permanently inerts `isHost()` and the echo suppressions, and rebuilding
   * the client to recover was the workaround every platform hand-rolled. The
   * CLASS never rewrites it on its own initiative (SPEC §9.2 — the consumer
   * owns the adoption; silently rewriting on first sight would mask the
   * ghost-identity class instead of naming it). All reads are live field
   * reads, so an adoption takes effect on the next decision with no other
   * reconfiguration — delivered frozen `group_state` snapshots are never
   * touched by it (c08 replace-only store law).
   */
  private memberId: string;
  private readonly memberName: string;
  private readonly options: SyncPlayClientOptions;
  private readonly timeSync: TimeSync;
  /** Coalescing window for sendSeek, ms; 0 = off (passthrough, timer-free). */
  private readonly seekThrottleMs: number;
  /** True while a coalescing window is open (a trailing flush timer is armed). */
  private seekWindowOpen = false;
  /**
   * The LAST (from,to) pair seen during the open window — latest-wins merge.
   * S-sp-031 (finding syncplay-038): the pair now carries its own age record
   * — `stampedAtMs` is when THIS target was merged, `windowDeadlineMs` the
   * due-close instant of the window holding it. The two trailing-drop laws
   * (supersession in `handleGroupState`, aging in `closeSeekWindow`) judge a
   * pending seek by them; the finding was exactly that a pending seek carried
   * no stamp, so a throttled clock could flush it minutes late, long after
   * the viewer moved on.
   */
  private pendingSeek: {
    from: number;
    to: number;
    stampedAtMs: number;
    windowDeadlineMs: number;
  } | null = null;
  /** The single owned flush timer (present only while {@link seekWindowOpen}). */
  private seekFlushTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * S-sp-031: the due-close instant (integer ms on the library's Date.now()
   * clock contract) of the CURRENT coalescing window, written at
   * {@link openSeekWindow} and stamped into every target merged into that
   * window. Meaningful only while {@link seekWindowOpen}.
   */
  private seekWindowDeadlineMs = 0;

  private group: SyncPlayGroup | null = null;
  /**
   * S-sp-034 (findings syncplay-047/-048): the position clamp's ceiling as a
   * PER-MEDIA-ID cache — the last-known POSITIVE `current_media_duration`
   * together with the `current_media_id` it was reported for, plus the media
   * id whose refresh keeps it honest. Written ONLY by the `group_state` fold
   * (the sole producer of both wire fields) and cleared wherever the room
   * changes: the explicit unwinds (`leaveGroup`, the disconnect arm,
   * `destroy`) AND the fold's own room-change branch — a `group_state`
   * swap never passes through the unwinds (S-sp-034 r1).
   * {@link positionOrDrop} and the fold's own
   * {@link clampedPosition} read this instead of the raw model field, so a
   * one-shot `duration: 0` fold no longer disarms the clamp (047) and a
   * media change without a fresh positive duration no longer leaves a stale
   * ceiling to rubber-band the new item's honest echo backward (048).
   * Single slot, not a map: only the CURRENT media's clamp is ever
   * consulted, and the key check is what drops a foreign-media duration.
   * The invariant `duration > 0` is enforced at the only write site.
   */
  private clampDuration: { mediaId: string | null; duration: number } | null = null;
  /**
   * S-syncplay-25 (finding phlix-syncplay-030): the monotonic-stamp watermark
   * for the opportunistic `group_state` replay guard — the trusted envelope
   * stamp ({@link SyncPlayClient.saneServerStamp}, unit-normalized to ms) of
   * the LAST ADOPTED fold, scoped to that fold's room. Single slot, not a
   * map: the replay class this cures is the same-room echo/backlog, and a
   * stale stamp for a DIFFERENT room must still adopt (cross-room replays
   * are never the convicted case — the slot moves with the adoption).
   * Written ONLY on adoption — a refused frame moves neither the store nor
   * the watermark. Deliberately NOT reset by `leaveGroup()`/`onDisconnect()`:
   * in-flight stale backlog after a reconnect IS the replay class, and fresh
   * server send-time stamps always outrank a surviving watermark (both live
   * producers re-stamp every frame at emit — SPEC §10.1).
   */
  private stateFoldStamp: { groupId: string; stampMs: number } | null = null;
  /**
   * S-syncplay-17 (finding phlix-syncplay-020): the intended-membership latch.
   * `handleGroupState` adopts a room ONLY while this is armed, so an in-flight
   * `group_state` echo that arrives AFTER a voluntary `leaveGroup()` can no
   * longer re-materialize the room we just left. Armed at construction (a
   * server-pushed first state is a legitimate adoption — SPEC §10.1 item 2's
   * fresh-state paths must not need a join call to function); disarmed by
   * `leaveGroup()` before its `group_leave` ships (SPY-5 unwind-before-send:
   * a throwing sink still leaves AND still disarms); re-armed by every
   * explicit `joinGroup()`/`createGroup()` before their dispatch.
   * `onDisconnect()` deliberately does NOT disarm (involuntary — resuming the
   * room by adopting the next state is lawful recovery), and `destroy()`
   * needs no latch write: the LW-046 routing halt already admits zero frames.
   */
  private intendsMembership = true;
  /**
   * LW-046: latch set by {@link SyncPlayClient.destroy}. The m18 docblock
   * already promised INERTY — this is the field that makes it true: inbound
   * routing, the void senders and the coalescer re-arm all consult it, and
   * the instance owns no timers past `destroy()` even when a `send` sink
   * re-enters the class mid-dispatch.
   */
  private destroyed = false;
  /** Local t1 of the most recent outstanding ping, ms. */
  private lastPingSendTime: number | null = null;
  /** SPY-S7: connection generation; bumped by onDisconnect. */
  private connectionEpoch = 0;
  /** SPY-S7: the generation `lastPingSendTime` was stamped in. */
  private pingEpoch = 0;
  /**
   * M-SYNCPLAY-14: consecutive REJECTED (but matched-consumed) time-sync
   * rounds — RTT-window rejections and no-usable-server_time rounds
   * (LW-043); reset by any accepted sample and by the sanctioned per-
   * connection teardown (`onDisconnect` — the streak is measurement history
   * of ONE connection). `destroy()` does NOT reset it: post-LW-046 every
   * reader sits behind the terminal latch, so a reset there was writing
   * history no one could ever read (w11 L10 re-review: the line was retired
   * dead state — the review's executed deletion probe kept the full battery
   * 425/425 green). Feeds `onSyncDegraded` so silence at the sync boundary
   * becomes observable.
   */
  private consecutiveSyncRejections = 0;
  /**
   * S-sp-013 (finding syncplay-014): consecutive ping rounds that AGED OUT
   * of the §10.1 slot with no pong — the silent-partition counter. It rides
   * the same per-connection reset law as {@link consecutiveSyncRejections}
   * (`onDisconnect` zeroes it; an answering pong zeroes it) and fires
   * `onSyncDegraded(streak, 'unanswered_ping')` ONCE, at
   * {@link UNANSWERED_PING_DEGRADE_THRESHOLD}.
   */
  private consecutiveUnansweredPings = 0;

  constructor(options: SyncPlayClientOptions) {
    this.options = options;
    this.send = options.send;
    this.now = options.now;
    this.memberId = options.memberId;
    this.memberName = options.memberName ?? 'Host';
    this.timeSync = new TimeSync(options.now);
    this.seekThrottleMs = SyncPlayClient.parseSeekThrottleMs(options.seekThrottleMs);
  }

  /**
   * Parse the seek-throttle window at the constructor boundary: accepted
   * domain = a finite number ≥ 0 (0 = off). Anything else is a
   * misconfiguration that must halt, not a value to silently re-default —
   * a consumer that asked for throttling and got a different number would
   * be tuning against a phantom.
   */
  private static parseSeekThrottleMs(raw: number | undefined): number {
    if (raw === undefined) {
      return DEFAULT_SEEK_THROTTLE_MS;
    }
    // SPY-15: ceiling = 2^31-1 ms — setTimeout coerces larger delays to 1ms
    // (a tight loop instead of a throttle), so refuse them at the boundary.
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > 2147483647) {
      throw new TypeError(
        `SyncPlayClient: seekThrottleMs must be a finite number in [0, 2147483647] ` +
          `(0 disables the seek coalescing throttle), got ${String(raw)}`,
      );
    }
    return raw;
  }

  /**
   * LW-045 (review syncplay__secnet): parse the group-gate password hash at
   * the call boundary. Accepted domain = undefined (no password) or the
   * CANONICAL wire form: 64 lowercase hex chars. This is deliberately
   * STRICTER-THAN-SERVER local validation, not a mirrored wire law — the
   * authority, read at phlix-server tip `4a30962600`
   * (`SyncPlayManager::groupPasswordGate` :2238-2250), `strtolower`s the raw
   * value BEFORE matching `/^([0-9a-f]{64})$/` and compares with
   * `hash_equals` against the lowercase store: an uppercase 64-hex copy
   * case-folds and DOES authenticate on `:8097` (`openssl dgst` prints
   * lowercase in the first place — the pre-wave parenthetical here was
   * doubly wrong; forward-corrected in CHANGELOG, never edited in place).
   * The refusal of non-canonical shapes (uppercase, short, long, non-hex,
   * a plaintext password mis-passed) stands as fail-fast law: canonical
   * form is lowercase and this library never ships a value it had to
   * normalize to admit — but the law it enforces is LOCAL. Anything
   * present-but-malformed THROWS; nothing is silently shipped or coerced.
   * The message reports only shape facts (typeof; length for strings —
   * never a coercion of unknown garbage): a mis-passed plaintext secret
   * must not be echoed into logs.
   */
  private static parsePasswordHash(raw: string | undefined): string | undefined {
    if (raw === undefined) {
      return undefined;
    }
    if (typeof raw !== 'string' || !/^([0-9a-f]{64})$/.test(raw)) {
      // Coercion-safe refusal (w11 L10 re-review): the message builder runs
      // on values the TYPE forbids and must not crash — or fabricate — while
      // composing its own text. `String(raw)` throws on uncoercible garbage
      // (e.g. `Object.create(null)`: an engine TypeError would silently
      // replace this curated message), and on a symbol it renders
      // "Symbol(desc)" — reporting the length OF THAT RENDERING is a
      // fabricated shape fact. Length is a property of strings, so only the
      // string arm states it; every other runtime value is disclosed by
      // typeof alone, never coerced.
      // SPY-14: the string arm no longer states its length either — a
      // near-miss credential's length is a secret-shape fact; typeof only.
      throw new TypeError(
        'SyncPlayClient: passwordHash must be undefined or 64 lowercase hex ' +
          'characters (unsalted SHA-256 hex; SPEC §4/§8.2, canonical form of ' +
          'the server gate SyncPlayManager::groupPasswordGate) — this library ' +
          'ships canonical form only: a present-but-malformed value is ' +
          'refused as a local fail-fast (stricter than the server, whose gate ' +
          'case-folds before matching) and is never shipped or coerced. Got a ' +
          `${typeof raw}.`,
      );
    }
    return raw;
  }

  /**
   * SPY-16: outbound position guard (mirror of the inbound finite law) —
   * a position that is not a finite number >= 0 is a caller bug that would
   * serialize to `null` (NaN/Infinity) or a negative on the wire. Throw
   * before any state change or dispatch.
   */
  private static assertPosition(name: string, value: number): void {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new TypeError(
        `SyncPlayClient: ${name} must be a finite number >= 0, got ${typeof value === 'number' ? String(value) : typeof value}`,
      );
    }
  }

  // --- Accessors -----------------------------------------------------------

  /** The TimeSync instance (for status/offset queries). */
  getTimeSync(): TimeSync {
    return this.timeSync;
  }

  /**
   * The current group, or null if not in one.
   *
   * phlix-syncplay-008: the returned object IS the library's stored model,
   * frozen at every store (see {@link SyncPlayClient.freezeGroup} for the
   * exact scope). Reading and keeping the reference is the contract; writing
   * throws (strict-mode consumers) instead of corrupting the library's state
   * and the next fold's diff baseline.
   */
  getGroup(): SyncPlayGroup | null {
    return this.group;
  }

  /** This member's id. */
  getMemberId(): string {
    return this.memberId;
  }

  /**
   * True if this member is the current host of the current group — i.e.
   * `group.host_id === this.memberId`, the server-stamped host against the
   * CURRENT id (the ctor value unless a {@link SyncPlayClient.adoptServerIdentity}
   * seam-adoption replaced it — S-syncplay-03; the read is live, so an
   * adoption flips this immediately). Sound only under the identity coupling
   * documented on {@link SyncPlayClientOptions.memberId}: with a
   * fabricated/mismatched ctor id this is permanently false for a true host
   * (the dead-host bug class, SPEC §9) until the consumer reconciles through
   * the seam. Server truth: `host_id` is always the derived id
   * (`SyncPlayManager.php` groups key members by `$connection->getUserId()`;
   * hub rooms key by `$client->clientId`, `SyncPlayRelayWorker.php:1041` @f85f48ec).
   */
  isHost(): boolean {
    return this.group !== null && this.group.host_id === this.memberId;
  }

  /**
   * S-syncplay-03 (finding phlix-syncplay-003, High): install the
   * server-stamped identity — SPEC §9.2's hub-relay adoption path promoted
   * from a per-platform rebuild workaround to a first-class seam.
   *
   * CONSUMER-DRIVEN BY DESIGN: the class never calls this itself and never
   * rewrites the ctor id on its own initiative — silently adopting on first
   * sight would mask the ghost-identity class instead of naming it (the law
   * on {@link SyncPlayClientOptions.memberId}). The intended call site is the
   * {@link SyncPlayClientOptions.onIdentityMismatch} handler (or anywhere a
   * consumer holds `onState`'s `yourId`): the consumer that wants server
   * truth calls this with the server-stamped id; consumers that want the old
   * behavior call nothing and change nothing.
   *
   * Once installed, EVERY identity decision uses it live:
   * {@link SyncPlayClient.isHost}, the play/seek echo suppressions, the
   * `member_id`/`user_id` stamps on outbound frames, and the
   * `departed === me` check in `handleHostElect`. Delivered `group_state`
   * snapshots are NOT rebuilt or written into — the replacement is a field
   * swap, never an in-place write to a frozen delivered frame (c08 store law).
   *
   * Boundary rules follow the house order (cf. {@link SyncPlayClient.createGroup}
   * / LW-045): a bad-shape argument THROWS a TypeError even on a destroyed
   * instance — the accepted domain is a non-empty string (both carriers only
   * ever stamp non-empty ids: JWT subject / per-connection uuid); after the
   * parse, a destroyed instance is inert (LW-046) and returns false; an id
   * equal to the current one is a no-op returning false. TRUE only when an
   * actual replacement happened.
   *
   * Reconnect: {@link SyncPlayClient.onDisconnect} does NOT revert an
   * adoption — identity is not transport history. A hub re-dial stamps a NEW
   * per-connection uuid, which surfaces as a fresh
   * {@link SyncPlayClientOptions.onIdentityMismatch} on the first frame after
   * the rejoin; re-adopting is the consumer's decision again.
   */
  adoptServerIdentity(serverYourId: string): boolean {
    if (typeof serverYourId !== 'string' || serverYourId === '') {
      throw new TypeError(
        'SyncPlayClient: adoptServerIdentity requires the server-stamped ' +
          '`your_id` as a non-empty string (SPEC §9.2 — it arrives via ' +
          'onState/onIdentityMismatch), got ' +
          (typeof serverYourId === 'string' ? 'an empty string' : `a ${typeof serverYourId}`) +
          '.',
      );
    }
    if (this.destroyed) {
      return false;
    }
    if (serverYourId === this.memberId) {
      return false;
    }
    this.memberId = serverYourId;
    return true;
  }

  /** Server-synchronized current time (ms). */
  getSynchronizedTime(): number {
    return this.timeSync.getSynchronizedTime(this.now());
  }

  /**
   * SYNC-READINESS (SPEC §5, finding phlix-syncplay-018): `true` once at least
   * one TIME_PONG sample has been accepted, i.e. getSynchronizedTime() answers
   * with a server-verified clock instead of the raw local one. Readiness is ONE
   * accepted sample — deliberately NOT the isStable() law (SPEC §5: `samples ≥
   * OFFSET_SAMPLE_COUNT` with offset variance `< STABILITY_VARIANCE_THRESHOLD`):
   * waiting for stability would stall first stamps for the whole buffer warm-up.
   * While false, the outbound playback senders below OMIT `server_time`
   * entirely (§4.2 echo law: the server's `?? time()` arm owns the absence);
   * stamping an unverified skew would anchor the entire room to it.
   */
  isSyncReady(): boolean {
    return this.timeSync.getSampleCount() > 0;
  }

  // --- Group management ----------------------------------------------------

  /**
   * Create a group with this member as host. `passwordHash` is SHA-256 hex.
   *
   * SECURITY (see SPEC §8/§9): the `member_id` placed on this frame is
   * **self-asserted** (from the constructor `memberId`) and MUST NOT be trusted
   * for authorization. A correct server derives the effective member/host id
   * from the authenticated connection and ignores the client-supplied value for
   * access control. `passwordHash` is an unsalted, **replayable** SHA-256 group
   * gate — not an identity. The server MUST authenticate the connection before
   * accepting this frame.
   *
   * Hub-relay caveat (phlix-syncplay-057): on the hub relay (`:8804`) this
   * group password is inert — the hub's canonical create/join lanes collapse
   * into `handleCanonicalJoin`, which accepts-and-ignores `password_hash` and
   * `password` (phlix-hub `SyncPlayRelayWorker` @ b7ad2a3e). The room lives
   * inside the caller's own `(server_id, owner)` scope, and that scope is the
   * real gate on that carrier. Password enforcement exists only on the server
   * `:8097` direct path (`SyncPlayManager` + `JoinPasswordThrottle`).
   * See SPEC §8.2.
   */
  createGroup(groupName: string, passwordHash?: string): void {
    // LW-045: parse (THROWS on malformed) BEFORE any other work — an invalid
    // argument is a caller bug on every lifecycle path. LW-046: a destroyed
    // instance is inert and ships nothing.
    const parsed = SyncPlayClient.parsePasswordHash(passwordHash);
    if (this.destroyed) {
      return;
    }
    const payload: GroupCreatePayload = {
      group_name: groupName,
      member_id: this.memberId,
      member_name: this.memberName,
    };
    if (parsed !== undefined) {
      payload.password_hash = parsed;
    }
    // S-syncplay-17: an explicit create IS the intent to be in a room — re-arm
    // before dispatch (SPY-5 symmetry: the caller joined either way).
    this.intendsMembership = true;
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.GROUP_CREATE, payload);
  }

  /**
   * Join an existing group by id. `passwordHash` is SHA-256 hex.
   *
   * SECURITY (see SPEC §8/§9): the `member_id` on this frame is **self-asserted**
   * and MUST NOT be trusted for authorization — the server derives the effective
   * id from the authenticated connection. `passwordHash` is an unsalted,
   * **replayable** SHA-256 group gate, not an identity.
   *
   * Hub-relay caveat (phlix-syncplay-057): on the hub relay (`:8804`) this
   * group password is inert — the hub accepts-and-ignores `password_hash` and
   * `password` on the canonical join lane, so a password-protected group is
   * NOT gated on that carrier; the caller's own `(server_id, owner)` scope is.
   * Enforcement is server-`:8097`-direct only. See {@link createGroup} and
   * SPEC §8.2.
   */
  joinGroup(groupId: string, passwordHash?: string): void {
    // LW-045 / LW-046: same parse-before-lifecycle law as {@link createGroup}.
    const parsed = SyncPlayClient.parsePasswordHash(passwordHash);
    if (this.destroyed) {
      return;
    }
    const payload: GroupJoinPayload = {
      group_id: groupId,
      member_id: this.memberId,
      member_name: this.memberName,
    };
    if (parsed !== undefined) {
      payload.password_hash = parsed;
    }
    // S-syncplay-17: re-arm the intended-membership latch (see {@link createGroup}).
    this.intendsMembership = true;
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.GROUP_JOIN, payload);
  }

  /**
   * Leave the current group. Returns whether the LEAVE frame actually
   * dispatched — `false` with no cached group (CONSOLIDATED m4: the silent
   * void no-op gave wrappers no way to show "still joining").
   *
   * S-syncplay-17: the leave is VOLUNTARY, so it also disarms the
   * intended-membership latch — a late `group_state` echo for the room just
   * left is refused whole (`SPEC §10.1`, finding phlix-syncplay-020). Only an
   * explicit `joinGroup()`/`createGroup()` re-arms.
   *
   * S-sp-012: the frame body is typed by {@link GroupLeavePayload} at the
   * `dispatch` call — the outbound payload map, not a free `Record`.
   */
  leaveGroup(): boolean {
    if (this.group === null) {
      return false;
    }
    // A coalesced seek that never shipped belongs to the room we are leaving.
    this.cancelSeekCoalescing();
    // SPY-5: unwind BEFORE the send — a throwing sink (closed socket) must not
    // leave the stale group cached; the caller left either way. The latch
    // unwinds with the cache for the same reason (S-syncplay-17).
    const groupId = this.group.group_id;
    this.group = null;
    // S-sp-034: the clamp ceiling describes THIS room's media — it leaves
    // with the room, so the next adoption starts unclamped, not rubber-banded
    // by a duration cached for the room just left.
    this.clampDuration = null;
    this.intendsMembership = false;
    const payload: GroupLeavePayload = {
      group_id: groupId,
      member_id: this.memberId,
    };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.GROUP_LEAVE, payload);
    return true;
  }

  // --- Playback ------------------------------------------------------------
  //
  // Roster truth (SPEC §9 item 2 / §9.1): the producers NOT_HOST-gate play,
  // pause, seek, queue and host_transfer to the current host. sendPlay/
  // sendPause/sendSeek below are those host commands; reportPosition's
  // PLAYBACK_SYNC frame is NOT on that roster — it is a member-permitted
  // STATE REPORT any authenticated group member may send on both carriers.
  //
  // SECURITY (see SPEC §9): every playback sender below stamps the frame with
  // this client's self-asserted `member_id` and — once isSyncReady() is true —
  // a synchronized `server_time`. The server MUST authorize the action by the
  // *authenticated connection's* identity (not by the claimed `member_id`) and
  // MUST overwrite the sender id with the authenticated one before
  // rebroadcasting. The echo-suppression in handlePlayback/handleSeek relies on
  // that server-set sender id.
  //
  // SYNC-READINESS STAMP LAW (SPEC §5, finding phlix-syncplay-018): before the
  // first accepted TIME_PONG a stamp would merely be the raw local clock —
  // anchoring the whole room to an unverified skew is worse than silence, so
  // the key is OMITTED entirely while isSyncReady() is false and §4.2's echo
  // law lets the server's `?? time()` arm own the absence.

  /**
   * Host command: play at `position` (ms). Returns whether the frame
   * dispatched — `false` with no cached group. The same boolean law covers
   * {@link sendPause}, {@link sendSeek}, {@link reportPosition},
   * {@link sendChat}, {@link sendTyping} and {@link leaveGroup}
   * (CONSOLIDATED m4): "accepted for sending" must be observable, silence is
   * not. `true` means the library handed the frame to the `send` sink, not
   * that the server accepted it — the receipt story is the echo/error lane.
   *
   * @throws TypeError on non-finite or negative position
   */
  sendPlay(position: number): boolean {
    SyncPlayClient.assertPosition('position', position);
    if (this.group === null) {
      return false;
    }
    const payload: PlaybackPlayPayload = {
      group_id: this.group.group_id,
      member_id: this.memberId,
      position,
      ...(this.isSyncReady() ? { server_time: this.getSynchronizedTime() } : {}),
    };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.PLAYBACK_PLAY, payload);
    return true;
  }

  /**
   * Host command: pause at `position` (ms). Boolean law per {@link sendPlay}.
   *
   * @throws TypeError on non-finite or negative position
   */
  sendPause(position: number): boolean {
    SyncPlayClient.assertPosition('position', position);
    if (this.group === null) {
      return false;
    }
    const payload: PlaybackPausePayload = {
      group_id: this.group.group_id,
      member_id: this.memberId,
      position,
      ...(this.isSyncReady() ? { server_time: this.getSynchronizedTime() } : {}),
    };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.PLAYBACK_PAUSE, payload);
    return true;
  }

  /**
   * Send a seek command, coalesced against key-repeat by the
   * {@link SyncPlayClientOptions.seekThrottleMs} throttle (leading + trailing,
   * latest-wins — see the option's docblock for the full stance).
   *
   * With the throttle OFF (`seekThrottleMs: 0`) this is the original bare
   * dispatch: every call ships one frame synchronously. WITH it on, the first
   * call of a burst ships synchronously and repeats merge into a single
   * trailing frame at the window's close — the wire never sees an
   * intermediate target. The trailing frame is not guaranteed: a pending
   * target superseded by a `group_state` position at-or-past it, or aged
   * past the window plus timer grace at flush time, is dropped (the two
   * laws — with their silent-cancel posture — are on
   * {@link SyncPlayClientOptions.seekThrottleMs}; S-sp-031).
   *
   * Returns whether the intent was ACCEPTED for the wire — `false` with no
   * cached group; `true` both when a frame dispatched synchronously and when
   * the call merged latest-wins into an open window (CONSOLIDATED m4).
   * Acceptance is not delivery: the merged intent can still be dropped by
   * the two S-sp-031 laws above, and the lossy timer-flush arms stay the
   * vanished group (defensive arm in `closeSeekWindow`) and a `send` that
   * threw (guarded — `'send-failed'` on
   * {@link SyncPlayClientOptions.onFrameDropped}).
   *
   * @throws TypeError on non-finite or negative position
   */
  sendSeek(fromPosition: number, toPosition: number): boolean {
    SyncPlayClient.assertPosition('fromPosition', fromPosition);
    SyncPlayClient.assertPosition('toPosition', toPosition);
    if (this.group === null) {
      return false;
    }
    if (this.seekWindowOpen) {
      // Latest-wins: replace the pending target; intermediate seeks are
      // meaningless, so nothing else from the burst survives. S-sp-031
      // (finding syncplay-038): the replacement carries a FRESH age stamp —
      // the window flushes the LAST target, so the age that matters is when
      // THIS merge happened, not when the burst started (an unbroken hold
      // stays young; only a silent tail ages).
      this.pendingSeek = {
        from: fromPosition,
        to: toPosition,
        stampedAtMs: Math.trunc(this.now()),
        windowDeadlineMs: this.seekWindowDeadlineMs,
      };
      return true;
    }
    this.dispatchSeek(fromPosition, toPosition);
    // LW-046 (review asphp #6): a `send` sink that re-enters sendSeek during
    // the synchronous dispatch above has ALREADY opened the window — opening
    // unconditionally here overwrote its handle, orphaning a timer that
    // `cancelSeekCoalescing` could never clear. Open only if we still own none.
    if (this.seekThrottleMs > 0 && !this.seekWindowOpen) {
      this.openSeekWindow();
    }
    return true;
  }

  /**
   * Convenience for the "jump to" case (phlix-syncplay-059): seek the group to
   * `toPosition` (ms) using the CACHED group's
   * {@link SyncPlayGroup.playback_position} as the seek origin, instead of
   * forcing every caller to carry its own `fromPos` (the shape that left a
   * `fromPos = 0` stub in consumers — fabricating the origin is exactly the
   * lie this method exists to remove). The cached read is safe by S-syncplay-08:
   * the stored snapshot is frozen, and this method NEVER mutates it — it
   * forwards the freshly-read number into {@link sendSeek} and touches nothing.
   *
   * Coalescing is sendSeek's: with {@link SyncPlayClientOptions.seekThrottleMs}
   * on, a burst of `seekTo` calls merges latest-wins into one trailing frame,
   * and a `seekTo` mixed with explicit two-arg `sendSeek` calls shares the same
   * window. The boolean law is sendSeek's too (CONSOLIDATED m4): `false` with
   * no cached group, `true` when the intent was accepted for the wire.
   *
   * Every store-site folds `playback_position` through `clampedPosition`, so a
   * stored group always carries a finite number >= 0; the guard below is a
   * backstop for a future nulling path (same defensive precedent as the
   * vanished-group arm in `closeSeekWindow`) and REFUSES rather than dispatch a
   * seek whose origin it cannot name.
   *
   * @throws TypeError on non-finite or negative toPosition
   */
  seekTo(toPosition: number): boolean {
    SyncPlayClient.assertPosition('toPosition', toPosition);
    if (this.group === null) {
      return false;
    }
    const fromPosition = this.group.playback_position;
    if (!Number.isFinite(fromPosition) || fromPosition < 0) {
      // Defensive: violates the clampedPosition invariant of every store-site.
      // Refuse honestly — fabricating from = 0 is the 059 bug, not a cure.
      return false;
    }
    return this.sendSeek(fromPosition, toPosition);
  }

  /** The single PLAYBACK_SEEK wire point — leading and trailing edges share it. */
  private dispatchSeek(fromPosition: number, toPosition: number): void {
    if (this.group === null) {
      return;
    }
    const payload: PlaybackSeekPayload = {
      group_id: this.group.group_id,
      member_id: this.memberId,
      from_position: fromPosition,
      to_position: toPosition,
      ...(this.isSyncReady() ? { server_time: this.getSynchronizedTime() } : {}),
    };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.PLAYBACK_SEEK, payload);
  }

  /** Arm the window's trailing flush. This is the library's ONLY owned timer. */
  private openSeekWindow(): void {
    this.seekWindowOpen = true;
    // S-sp-031: record the window's due-close instant on the library's
    // Date.now()-ms clock contract (Math.trunc matches the ping stamps).
    // The setTimeout below is scheduled from the same instant, so the two
    // agree by construction; the deadline is what the aging law can judge
    // when a throttled/suspended clock fires the timer LATE.
    this.seekWindowDeadlineMs = Math.trunc(this.now()) + this.seekThrottleMs;
    this.seekFlushTimer = setTimeout(() => {
      // CONSOLIDATED m17 (review asphp MINOR-5): browsers THROW from `send`
      // on a CLOSED socket, and this call sits on a bare timer — an escaped
      // throw would surface as an uncaught `setTimeout` exception. Catch it
      // and report the loss through the garbage-observability seam. State is
      // already unwound by `closeSeekWindow` before the dispatch attempt
      // (window closed, pending cleared), and the failed re-arm leaves the
      // instance timer-free — a later sendSeek simply opens a fresh window.
      try {
        this.closeSeekWindow();
      } catch {
        // SPY-20: the report seam is consumer code on a bare timer — a throw
        // from it must not escape as an uncaught setTimeout exception.
        try {
          this.options.onFrameDropped?.('send-failed', null);
        } catch {
          // swallowed by design: nowhere left to report.
        }
      }
    }, this.seekThrottleMs);
  }

  /**
   * Window boundary: flush the latest coalesced target as ONE trailing frame
   * and immediately re-arm (a continued hold is then rate-capped at one frame
   * per window); with nothing pending, close cleanly and own no timer.
   *
   * S-sp-031 (finding syncplay-038) adds the AGE law at this boundary: a
   * pending target older than the window plus {@link SEEK_STALE_GRACE_MS}
   * means the flush itself fired late — a background-tab clamp or a device
   * suspend held the one owned timer while the viewer moved on. That intent
   * is DROPPED, not shipped: the trailing frame's `server_time` would stamp
   * honestly at flush time, but the SEEK TARGET is minutes stale and the
   * room has outlived it — shipping is the ghost-seek the finding convicts.
   * The drop closes the window without re-arming (the burst is over by
   * definition — a still-held key would have re-merged and kept the target
   * young); the next `sendSeek` is a fresh leading edge.
   */
  private closeSeekWindow(): void {
    this.seekWindowOpen = false;
    this.seekFlushTimer = null;
    const pending = this.pendingSeek;
    if (pending === null) {
      return;
    }
    this.pendingSeek = null;
    if (this.group === null) {
      // Defensive: leaveGroup/onDisconnect cancel the window eagerly, so a
      // vanished group here means a future nulling path forgot to; drop the
      // stale intent rather than send it into nothing.
      return;
    }
    // S-sp-031 age judgment, on the library's Date.now()-ms clock contract.
    // A timer firing on schedule carries a target merged at most one window
    // ago (latest-wins refreshes the stamp on every merge), so this arm
    // convicts only a late flush, never a normal burst close.
    if (Math.trunc(this.now()) - pending.stampedAtMs > this.seekThrottleMs + SEEK_STALE_GRACE_MS) {
      return;
    }
    this.dispatchSeek(pending.from, pending.to);
    // LW-046: the dispatch above runs consumer code. If a re-entrant sendSeek
    // already opened a fresh window, or the sink destroyed/left the client
    // (destroy(), onDisconnect() — both null the group), re-arming here would
    // own a timer on an instance that promised zero. Re-arm only when the
    // client is still alive, grouped, and owns no window.
    if (!this.destroyed && this.group !== null && this.seekThrottleMs > 0 && !this.seekWindowOpen) {
      this.openSeekWindow();
    }
  }

  /**
   * Drop any coalesced intent and disarm the window (leave/disconnect, and
   * since S-sp-031 the supersession law in `handleGroupState`). Silent by
   * design — same posture as the room-change cancel it already serves: a
   * lawfully dropped local intent never became a wire frame, so there is no
   * frame to report through `onFrameDropped`.
   */
  private cancelSeekCoalescing(): void {
    this.pendingSeek = null;
    if (this.seekFlushTimer !== null) {
      clearTimeout(this.seekFlushTimer);
      this.seekFlushTimer = null;
    }
    this.seekWindowOpen = false;
  }

  /**
   * Periodic position report (PLAYBACK_SYNC).
   *
   * Member-permitted on both producers — no `NOT_HOST` gate covers this type
   * (SPEC §9 item 2 / §9.1); on `:8097` each accepted report is additionally
   * ingested for the S446 per-member drift policy (§4 `nudge`). Host-driven
   * pacing is an integration convention, never an authorization precondition.
   *
   * @throws TypeError on non-finite or negative position
   */
  reportPosition(position: number, isPlaying: boolean): boolean {
    SyncPlayClient.assertPosition('position', position);
    if (this.group === null) {
      return false;
    }
    const payload: PlaybackSyncPayload = {
      group_id: this.group.group_id,
      member_id: this.memberId,
      position,
      is_playing: isPlaying,
      ...(this.isSyncReady() ? { server_time: this.getSynchronizedTime() } : {}),
    };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.PLAYBACK_SYNC, payload);
    return true;
  }

  // --- Group enumeration / queue / host transfer (SPY-S12) -------------------
  //
  // Senders ride EXISTING wire codes only (SPEC §4.1/§4.2/§4.4): no new types.

  /**
   * Request the group list (`syncplay_group_list`, SPEC §4.1 — bare request,
   * no fields). The reply arrives through
   * {@link SyncPlayClientOptions.onGroupList}. Callable outside a group (that
   * is its point); returns `false` only on a destroyed instance. `true` means
   * the frame was handed to the `send` sink, not that the server answered.
   */
  listGroups(): boolean {
    if (this.destroyed) {
      return false;
    }
    // S-sp-012: the bare request is typed by {@link GroupListPayload} — the
    // `Record<string, never>` spelling of "envelope only, no payload fields".
    const payload: GroupListPayload = {};
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.GROUP_LIST, payload);
    return true;
  }

  /**
   * Host command: REPLACE the group's playback queue wholesale
   * (`syncplay_playback_queue`, SPEC §4.2, client shape `group_id` + `queue`
   * of `{ media_id, media_info? }`). NOT_HOST-gated by both producers; the
   * accepted queue comes back as the broadcast on
   * {@link SyncPlayClientOptions.onQueueChanged}. Boolean law per
   * {@link sendPlay} (`false` with no cached group).
   *
   * @throws TypeError when `queue` is not an array of items with a string `media_id`
   */
  sendQueue(queue: ReadonlyArray<Pick<PlaybackQueueItem, 'media_id' | 'media_info'>>): boolean {
    if (!Array.isArray(queue)) {
      throw new TypeError('SyncPlayClient: queue must be an array');
    }
    const items: Array<Pick<PlaybackQueueItem, 'media_id' | 'media_info'>> = [];
    for (const item of queue) {
      if (item === null || typeof item !== 'object' || typeof item.media_id !== 'string') {
        throw new TypeError('SyncPlayClient: every queue item needs a string media_id');
      }
      const out: Pick<PlaybackQueueItem, 'media_id' | 'media_info'> = { media_id: item.media_id };
      if (item.media_info !== undefined) {
        out.media_info = item.media_info;
      }
      items.push(out);
    }
    if (this.group === null) {
      return false;
    }
    const payload: PlaybackQueuePayload = {
      group_id: this.group.group_id,
      queue: items,
    };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.PLAYBACK_QUEUE, payload);
    return true;
  }

  /**
   * Host command: hand the host role to `newHostId`
   * (`syncplay_host_transfer`, SPEC §4.4: `group_id`, `current_host_id`,
   * `new_host_id`). `current_host_id` is this client's self-asserted
   * `memberId` (the server authorizes by the authenticated connection).
   * NOT_HOST-gated; the answer is a state re-fold, never an inbound
   * `host_transfer` frame: the `:8097` server (`SyncPlayManager`) and the
   * hub relay (`handleCanonicalHostTransfer`) BOTH answer with a fresh
   * broadcast `syncplay_group_state` — the new host rides `group.host_id`
   * into the state delivered by {@link SyncPlayClientOptions.onState}.
   * Build transfer UX on `onState`: `syncplay_host_elect` →
   * {@link SyncPlayClientOptions.onHostChanged} stays scoped to host
   * DEPARTURE on both carriers (SPEC §4.4/§6; see M-SYNCPLAY-03), never
   * the voluntary-transfer answer. Do not build on the defensive-only
   * `onHostTransfer` arm — zero live producers (see its own doc). Boolean
   * law per {@link sendPlay}.
   *
   * @throws TypeError when `newHostId` is not a non-empty string
   */
  transferHost(newHostId: string): boolean {
    if (typeof newHostId !== 'string' || newHostId === '') {
      throw new TypeError('SyncPlayClient: newHostId must be a non-empty string');
    }
    if (this.group === null) {
      return false;
    }
    const payload: HostTransferPayload = {
      group_id: this.group.group_id,
      current_host_id: this.memberId,
      new_host_id: newHostId,
    };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.HOST_TRANSFER, payload);
    return true;
  }

  // --- Chat (any member; both producers derive identity server-side) --------

  /**
   * Send a chat message to the group. Outbound shape mirrors the server's own
   * factory `Messages::chatMessage` (phlix-server
   * `src/Session/SyncPlay/Messages.php:564-574` @84e55800): `group_id` + this client's
   * self-asserted `member_id` + `message`.
   *
   * Producer law this method deliberately does NOT paper over (each half is
   * documented on {@link ChatBroadcastPayload} with cites):
   *  - the server IGNORES the claimed `member_id` and stamps the
   *    authenticated id on the rebroadcast (S289, `SyncPlayManager.php:1297` @84e55800);
   *  - a blank/whitespace `message` is dropped IN SILENCE on both carriers
   *    (server :1314-1316, hub :1791-1793) — no error frame, no echo. Gate
   *    your own senders (e.g. disable Send on empty) if you want that UX
   *    signal locally;
   *  - the accepted message ECHOES BACK TO YOU through
   *    {@link SyncPlayClientOptions.onChat} (fan-out includes the sender) —
   *    render chat from the callback only, never twice.
   * Outside a group the frame's `group_id` has no source, so the send is
   * REFUSED and returns `false` (CONSOLIDATED m4 — it used to be silent).
   */
  sendChat(message: string): boolean {
    if (this.group === null) {
      return false;
    }
    const payload: ChatPayload = {
      group_id: this.group.group_id,
      member_id: this.memberId,
      message,
    };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.CHAT, payload);
    return true;
  }

  /**
   * Announce typing state (`syncplay_typing`, {@link SyncPlayClientOptions.onMemberTyping}
   * is the inbound arm). Shape mirrors `Messages::chatTyping` (phlix-server
   * `Messages.php:604-614` @ `262f01d3`). Producers read `is_typing` as `=== true` or the
   * legacy `'1'` string (server `SyncPlayManager.php:1485` @262f01d3, hub
   * `SyncPlayRelayWorker.php:2623-2625` @ `65a0bc9d`) — a real boolean passes cleanly.
   * Identity is again server-derived (S289 :1473-1474). Unlike chat, the typing
   * fan-out EXCLUDES the sender (server `[$memberId]` :1490, hub
   * `$client->clientId` :2629), so your own indicator never echoes back, and
   * guard misses are SILENT for typing on both producers (no error frames for
   * a transient indicator — there is nothing to observe beyond the peers'
   * view).
   */
  sendTyping(isTyping: boolean): boolean {
    if (this.group === null) {
      return false;
    }
    const payload: TypingPayload = {
      group_id: this.group.group_id,
      member_id: this.memberId,
      is_typing: isTyping,
    };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.TYPING, payload);
    return true;
  }

  // --- Time sync -----------------------------------------------------------

  /**
   * Send a time_ping. Call periodically (e.g. every 10–30s).
   *
   * M-SYNCPLAY-13 (single-flight): a round is in flight exactly while
   * `lastPingSendTime` is set, and {@link handleTimePong} can only attribute a
   * pong to that ONE recorded send time — stacked pings from a burst would
   * arrive as echoes that mismatch the current slot and get refused, starving
   * the estimator. So a call with a ping outstanding is ignored, with one
   * escape: an unanswered ping older than `MAX_ACCEPTABLE_RTT` could never
   * seed a sample even if its pong still landed (the sample would be rejected
   * on `rtt`), so it is treated as lost and the next call re-pings. A lost
   * pong can therefore never wedge time sync forever; `onDisconnect()` also
   * clears the slot immediately (SPEC §10.1 item 3).
   *
   * The pacing itself is reusable: `startPinger()` (SPEC §5) wraps this same
   * law — through the shared `timePingAllowed` predicate — into a loop a
   * consumer drives with its own injected scheduler (finding phlix-syncplay-004).
   */
  pingTime(): void {
    // LW-046: a destroyed client owns no connection and no slots — ship nothing.
    if (this.destroyed) {
      return;
    }
    // SPY-2: the quad is INTEGER milliseconds. The server int-casts the
    // `client_time` it echoes (phlix-server/hub TimeSync), so a fractional t1
    // (a performance.now()-style clock) would never equal its own echo and
    // every pong would be refused as a cross-round straggler. Truncate at the
    // source so the sent, recorded, and echoed values are the same integer.
    const t1 = Math.trunc(this.now());
    // CONSOLIDATED m22 (review asphp MINOR-3): a BACKWARD wall-clock step made
    // the age NEGATIVE, and a negative age passes `<= MAX_ACCEPTABLE_RTT`
    // forever — the single-flight slot wedged, sync froze, stale offsets
    // served with full confidence. A negative age is not a fresh ping: re-ping
    // and let the newest send time own the slot (SPEC §10's "never wedge"
    // intent, finally true under clock steps). The law is ONE shared
    // predicate now — `timePingAllowed` — so a `startPinger` loop and a manual
    // ping meet identical pacing rules (SPEC §5, finding phlix-syncplay-004).
    if (!timePingAllowed(this.lastPingSendTime, t1)) {
      return;
    }
    // S-sp-013 (finding syncplay-014): reaching here WITH a slot still set
    // means the predicate refused an AGED round — no pong ever answered it
    // (the slot frees only on a matched pong, onDisconnect and destroy).
    // One unanswered round is ordinary loss; N consecutive ones is the
    // silent partition — a half-open transport that emits neither FIN nor
    // error, so every other observable stayed silent and the consumer kept
    // serving stale sync confidently. Count it; fire `onSyncDegraded` ONCE,
    // at the threshold, with the stated reason. The aging escape itself is
    // UNCHANGED law: the re-ping below proceeds exactly as before, and a
    // BACKWARD clock step (the negative-age arm of `timePingAllowed`) is the
    // same lost round — it too goes unanswered and counts.
    if (this.lastPingSendTime !== null) {
      this.consecutiveUnansweredPings += 1;
      if (this.consecutiveUnansweredPings === UNANSWERED_PING_DEGRADE_THRESHOLD) {
        this.options.onSyncDegraded?.(
          this.consecutiveUnansweredPings,
          'unanswered_ping',
        );
      }
    }
    this.lastPingSendTime = t1;
    this.pingEpoch = this.connectionEpoch;
    const payload: TimePingPayload = { client_time: t1 };
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.TIME_PING, payload);
  }

  /**
   * Ask the server for THIS member's sync-STATE advisory (`syncplay_time_sync`
   * — SPEC §3's `both` row, §4.5): the seam the reply path always had a
   * consumer for and never had a sender for (finding syncplay-008). The
   * library already fully processes the answer (`handleTimeSync` →
   * {@link SyncPlayClientOptions.onTimeSync}); this is the request half.
   *
   * The frame is BARE — `{}` over the §1 envelope, the shape the server's own
   * handler test feeds it (`phlix-server`
   * `tests/Unit/Session/SyncPlay/SyncPlayManagerTest.php:1175` @ `735dba9b`
   * sends `['type' => Messages::TYPE_TIME_SYNC]`). No `group_id`/`member_id`
   * is invented here: `handleTimeSync()` derives the requester from the
   * AUTHENTICATED CONNECTION and ignores a payload `member_id` (S289;
   * `src/Session/SyncPlay/SyncPlayManager.php:1907`, emit `:1931` @ `735dba9b`),
   * so a client-asserted identity on this frame has no honest reader.
   *
   * No correlation, no wait: there is no request id on the wire (SPEC §4
   * "Known limits — no frame dedupe field"), so `true` means the frame was
   * handed to the `send` sink — the same egress law as {@link listGroups}.
   * The reply arrives whenever it arrives, and a second request while one is
   * in flight simply buys a second advisory. Outside a room the server
   * answers `NOT_IN_GROUP` on {@link SyncPlayClientOptions.onError} rather
   * than saying nothing, so no local gate is needed to make that refusal
   * observable — and none is wanted, because a gate here would swallow the
   * honest error the carrier chose.
   *
   * CARRIER LAW — `:8097` ONLY. The hub `:8804` relay holds no server-clock
   * state and answers this request loudly with `hub.protocol_unsupported`
   * ("…use syncplay_time_ping", `phlix-hub`
   * `src/SyncPlay/SyncPlayRelayWorker.php:1744-1752` @ `7b47cac9`), a
   * documented deferral, not a bug to retry: on that carrier {@link pingTime}
   * is the only lawful time-sync request.
   *
   * What it buys that `pingTime()` does not: the ping paces THIS client's own
   * estimator (single-flight, M-SYNCPLAY-13); this request reads the server's
   * snapshot of the member's sync state — a re-prime check after a resume or
   * a reconnect, on demand, without waiting out a ping cadence.
   */
  requestTimeSync(): boolean {
    // LW-046: a destroyed client owns no connection and no slots — ship
    // nothing (the `listGroups()` bare-request precedent).
    if (this.destroyed) {
      return false;
    }
    // S-sp-012: the request half of the `time_sync` pair has NO payload
    // interface because it carries no payload — `Record<string, never>` is the
    // honest shape the dispatch map declares for this type (S289: the server
    // derives the requester from the authenticated connection).
    const payload: Record<string, never> = {};
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.TIME_SYNC, payload);
    return true;
  }

  // --- Connection lifecycle ------------------------------------------------

  /**
   * Reset all transient connection state. The consumer MUST call this when the
   * underlying WebSocket closes or errors, BEFORE attempting to reconnect.
   *
   * It (1) clears the {@link TimeSync} samples + drift (a fresh connection has a
   * new network path, so stale offsets/drift would corrupt the first post-
   * reconnect sync), (2) forgets the current group (the server-side membership
   * is gone once the socket drops), and (3) drops any outstanding ping so a late
   * pong from the dead connection cannot seed a bogus sample.
   *
   * RECOVERY SEQUENCE (see SPEC §10 / README "Reconnect recovery"):
   *   socket close/error → `onDisconnect()` → reconnect → re-`joinGroup(...)`
   *   → resume periodic `pingTime()`. Reconnect *backoff* (the retry timer) is a
   *   transport concern owned by the consumer; this library schedules no
   *   periodic timers (its one owned-timer exception is the sendSeek coalescing
   *   flush — cancelled here, disabled by `seekThrottleMs: 0`; README
   *   "Command repeat policy").
   */
  onDisconnect(): void {
    // SPY-1 / LW-046: destroy() is terminal — a socket-close handler that
    // outlives screen teardown must not fire the consumer's reconnect lane.
    if (this.destroyed) {
      return;
    }
    this.cancelSeekCoalescing();
    // SPY-S7: a new connection generation begins; any send time stamped in an
    // older one is no longer attributable by a non-echo pong.
    this.connectionEpoch += 1;
    this.timeSync.reset();
    // LW-043: the rejection streak is per-connection measurement history —
    // a fresh connection starts honest at zero (mirrors the timeSync.reset
    // two lines above, same rationale).
    this.consecutiveSyncRejections = 0;
    // S-sp-013: same per-connection law for the unanswered-round streak —
    // the fresh connection starts honest at zero, and a new partition on
    // the new path must earn its OWN N aged-out rounds before the signal
    // fires (the drop itself already freed the slot; §10.1 item 3).
    this.consecutiveUnansweredPings = 0;
    this.group = null;
    this.clampDuration = null; // S-sp-034: room-scoped ceiling leaves with the room
    this.lastPingSendTime = null;
    this.options.onDisconnect?.();
  }

  /**
   * CONSOLIDATED m18 (review asphp MINOR-6): screen-unmount teardown. Unwinds
   * everything {@link onDisconnect} unwinds that a destroyed instance can
   * still be observed through — coalescing cancelled, TimeSync window
   * cleared, cached group and outstanding ping dropped (the LW-043 streak
   * reset is onDisconnect's ALONE: post-LW-046 no reader of the counter
   * survives the latch, so the reset line here was unpinnable dead state
   * and was deleted in the w11 L10 re-review cure) — but fires NO consumer
   * callback: a component that is tearing down must not be dragged
   * back through its disconnect handler (and the disconnect path's
   * "reconnecting…" UI is the wrong signal for destroy). LW-046 makes the
   * INERT promise literally true: after `destroy()` the instance routes NO
   * inbound callbacks (`handleIncoming` returns before decoding), ships
   * NOTHING from `createGroup`/`joinGroup`/`pingTime` (silently inert), keeps
   * the `group === null` false-law for the boolean senders, and owns ZERO
   * timers — including when a `send` sink re-enters the class mid-dispatch.
   * Do not re-`joinGroup` on a destroyed instance: it is terminal by design
   * (the reconnect lane is {@link onDisconnect}); build the next client fresh.
   */
  destroy(): void {
    // LW-046: latch FIRST — every consulted path below (and any synchronous
    // sink re-entry from cancelSeekCoalescing's clear) sees a destroyed client.
    this.destroyed = true;
    this.cancelSeekCoalescing();
    this.timeSync.reset();
    this.group = null;
    this.clampDuration = null; // S-sp-034: same room-scoped unwind as onDisconnect
    this.lastPingSendTime = null;
  }

  // --- Inbound -------------------------------------------------------------

  /**
   * Route one inbound frame (string or parsed object). Feeds time-sync on pong,
   * applies group_state, surfaces playback commands, host changes, errors, info,
   * chat and queue updates. Frames whose type is outside the 19 canonical
   * `syncplay_*` types are surfaced via {@link SyncPlayClientOptions.onUnknownFrame};
   * the two formerly-ignored canonical types (syncplay_chat,
   * syncplay_playback_queue) are orchestrated since M-SYNCPLAY-11 through
   * {@link SyncPlayClientOptions.onChat} / {@link SyncPlayClientOptions.onQueueChanged}
   * and never reach that hook; undecodable and garbage-refused frames are
   * ignored too, but no longer silently — they surface through
   * {@link SyncPlayClientOptions.onFrameDropped} (CONSOLIDATED m5). A
   * destroyed instance (LW-046) routes nothing at all: `handleIncoming`
   * returns before decoding, firing no callback on any hook.
   */
  handleIncoming(raw: unknown): void {
    // LW-046: a destroyed instance is INERT — route nothing, fire nothing,
    // not even the garbage-observability hook (per m18, a torn-down consumer
    // must not be dragged back through its callbacks).
    if (this.destroyed) {
      return;
    }
    const decoded = decodeMessage(raw);
    if (decoded === null) {
      this.options.onFrameDropped?.('undecodable', raw);
      return;
    }
    if (!isCanonicalFrame(decoded)) {
      // CONSOLIDATED m19: canonicality is checked honestly, by the exported
      // guard, BEFORE the switch. S-syncplay-07: the guard is now the
      // type-predicate `isCanonicalFrame`, so the negative branch arrives as
      // the honest UnknownFrame WITHOUT a receiver-side cast. Foreign
      // vocabulary (hub `pending_command` and any consumer dialect) surfaces
      // on onUnknownFrame untouched — same behavior the old default arm
      // provided.
      this.options.onUnknownFrame?.(decoded);
      return;
    }
    const msg = decoded;

    // LW-049 (review syncplay__secnet #4) + phlix-syncplay-034: the
    // receiver-side mirror of the server's `protocol_version` VALUE law, on
    // canonical frames only. Truth mirrored: `:8097` MessageHandler refuses
    // integer stamps HIGHER than its PROTOCOL_VERSION; the hub :8804 gates
    // nothing. The codec was presence-keyed only (framing unwraps on the
    // key's existence), so a version-2 frame drove the v1 state machine. A
    // non-integer, an integer above what this decoder implements, or an
    // integer BELOW 1 is refused through the existing malformed-drop
    // machinery — no new wire vocabulary. The `>= 1` floor MATCHES the
    // server's current arm (SRV-46 era: `MessageHandler` rejects on
    // `is_int` + `< 1` + `> PROTOCOL_VERSION`): both live producers mint
    // `1` (server `Messages::PROTOCOL_VERSION`, hub
    // `SyncPlayRelayWorker::CANONICAL_PROTOCOL_VERSION`), so sub-1 stamps
    // have no honest sender, and an explicit garbage version is NOT the
    // documented absent shape (absent = legacy no-version; see SPY-S15
    // below).
    //
    // SPY-S15 (watch note — value arm TIGHTENED by phlix-syncplay-034): the
    // enforcement window is now loose on exactly one arm: an ABSENT
    // `protocol_version` stays TOLERATED because the legacy Tizen wrapper and
    // older servers omit the key. The former stale-integer tolerance is
    // closed — an explicit integer must now lie in [1, PROTOCOL_VERSION].
    // framing.ts `decodeMessage` remains presence-keyed on this key (it only
    // decides the wrapper unwrap; the VALUE law lives HERE, at the one
    // receiver boundary), so the halves stay in sync by division of labor,
    // not mirrored tolerance. SPEC §2's receiver-side mirror paragraph was
    // rotated to this arm by S-sp-004 (finding phlix-syncplay-004) — the stale
    // prose there is cured, so read §2 for the shipped law. The framing.ts
    // SPY-S15 note still narrates the pre-034 stale-integer tolerance in its
    // parenthetical; this file's arms above are the truth.
    if ('protocol_version' in msg) {
      // S-syncplay-07: honest read — `msg.protocol_version` is typed
      // `number | undefined` (WireEnvelope), so the value arms below handle
      // the absent-but-keyed shape directly; no `as` cast laundering.
      const version = msg.protocol_version;
      if (
        typeof version !== 'number' ||
        !Number.isInteger(version) ||
        version < 1 ||
        version > PROTOCOL_VERSION
      ) {
        this.options.onFrameDropped?.('malformed', msg);
        return;
      }
    }

    switch (msg.type) {
      case SYNCPLAY_MESSAGE_TYPES.TIME_PONG:
        this.handleTimePong(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.GROUP_STATE:
        this.handleGroupState(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.PLAYBACK_PLAY:
        this.handlePlayback('play', msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.PLAYBACK_PAUSE:
        this.handlePlayback('pause', msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.PLAYBACK_SEEK:
        this.handleSeek(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.HOST_ELECT:
        this.handleHostElect(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.INFO:
        this.handleInfo(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.ERROR:
        this.handleError(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.TYPING:
        this.handleTyping(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.HOST_TRANSFER:
        this.handleHostTransfer(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.PLAYBACK_SYNC:
        this.handlePlaybackSync(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.TIME_SYNC:
        this.handleTimeSync(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.GROUP_LIST:
        this.handleGroupList(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.CHAT:
        this.handleChat(msg);
        break;
      case SYNCPLAY_MESSAGE_TYPES.PLAYBACK_QUEUE:
        this.handlePlaybackQueueBroadcast(msg);
        break;
      default:
        // S298 (still true) + CONSOLIDATED m19: non-canonical vocabulary now
        // exits handleIncoming through isCanonicalFrame ABOVE the switch,
        // typed as UnknownFrame. This arm keeps its meaning for canonical
        // types with no honest inbound producer (an echoed outbound-only
        // group_create, a stray time_ping): surfaced as unknown-to-this-client
        // rather than dropped. The library validates nothing here; it stays
        // protocol-pure.
        this.options.onUnknownFrame?.(msg);
        break;
    }
  }

  // --- Inbound handlers ----------------------------------------------------

  /**
   * `TIME_PONG` arm. S-sp-012 (finding syncplay-010): the {@link TimePongPayload}
   * fields are read as `unknown` off the raw record and
   * narrowed by their own guards below — the pre-cure `msg as
   * Partial<TimePongPayload>` named the payload type for a frame no field
   * gate had touched. The type-level tie to the arm is
   * `SyncPlayInboundPayloadByType` in `messages.ts`.
   */
  private handleTimePong(msg: RawMessage): void {
    // SPEC §10.1.3 (verbatim): "The outstanding ping — a late `time_pong` from
    // the dead connection must not seed a sample, so the recorded send time
    // (`lastPingSendTime`) is dropped." `onDisconnect()` performs that drop, so
    // a pong that arrives with NO outstanding ping recorded is exactly the late
    // frame the clause forbids — refuse it before touching TimeSync.
    //
    // The pre-fix code read `pong.client_time` straight off the frame as t1 and
    // only fell back to `lastPingSendTime` when it was ABSENT. But the live
    // server always echoes `client_time` (`Messages::timePong` /
    // `TimeSync::processPing` in phlix-server), so that fallback was dead
    // against reality and the primary branch trusted the frame unconditionally:
    // after a disconnect the still-buffered pong's echoed t1 (old path) paired
    // with a fresh t4 (new path) seeded a quad spanning two connections,
    // corrupting the clean window §10.1 exists to protect. The dropped send
    // time is therefore the liveness signal — the echoed value is only trusted
    // once a live ping is outstanding to match it against.
    const outstanding = this.lastPingSendTime;
    if (outstanding === null) {
      return;
    }

    // S-sp-012: the arm's field view is keyed by TimePongPayload — a field the
    // interface does not declare cannot be read here at all, and every value
    // still arrives `unknown` for the guards below to narrow.
    const pong = SyncPlayClient.fields<TimePongPayload>(msg);
    // M-SYNCPLAY-19: a JSON `1e999` echo decodes to Infinity and passes a bare
    // `typeof === 'number'` check. A corrupt echo is treated as an ABSENT one
    // (fall back to the recorded send time) — same honest path as the
    // pre-echo frame shape this library's own callers emit.
    const echoed =
      typeof msg.client_time === 'number' && Number.isFinite(msg.client_time)
        ? msg.client_time
        : null;

    // Fast-reconnect regime: a fresh ping may already be outstanding on the NEW
    // connection when a straggler pong from the torn-down one lands, so the
    // null check alone misses it. The server echoes verbatim the `client_time`
    // we sent, so a pong whose echo does not equal our current outstanding
    // send time belongs to a different round-trip (and — on the integer-ms
    // Date.now() clock this library's contract mandates — a different
    // connection). Refuse it and LEAVE the outstanding ping untouched: its real
    // pong may still arrive.
    if (echoed !== null && echoed !== outstanding) {
      return;
    }

    // SPY-S7 + phlix-syncplay-047: the generation law covers BOTH pong arms.
    // A send time stamped in an OLDER connection generation is refused whole
    // (slot untouched, nothing sampled) — the pre-echo arm because a non-echo
    // pong is attributable only to the current generation, and the echo arm
    // because on an integer-ms clock a straggler from the dead generation can
    // echo a t1 the current slot also carries. The pre-cure shape exempted
    // the echo arm (`echoed === null && …`), so a wrong-epoch match reached
    // addSample; with t3 == t2 the estimator's rtt never contains t2, and the
    // cross-generation quad poisoned the clock.
    if (this.pingEpoch !== this.connectionEpoch) {
      return;
    }

    // S-sp-013 (finding syncplay-014): a pong that reaches THIS line answers
    // the outstanding round — even if every gate below refuses it (a refused
    // pong still proves the peer is talking). The unanswered streak is over;
    // the age-out signal can start a fresh run of counting from zero. The
    // echo-mismatch and stale-generation returns ABOVE deliberately do NOT
    // reset: a straggler from another round or another generation is not an
    // answer to THIS round, which still sits unanswered.
    this.consecutiveUnansweredPings = 0;

    // SPY-2: t4 on the same integer-ms scale as t1 (see {@link pingTime}).
    const t4 = Math.trunc(this.now());
    // Prefer the matched echo; otherwise fall back to our recorded send time
    // (the pre-echo shape this library's own callers may emit).
    const t1 = echoed ?? outstanding;

    // phlix-syncplay-050 (S-sp-033): a no-echo / corrupt-echo pong whose server
    // stamp falls OUTSIDE the round window it claims to answer is not that
    // round's answer — refuse with the live round's slot UNTOUCHED, the law the
    // echo-mismatch arm above applies to a straggler it can identify by its
    // echo. This arm ADDS the LW-043 count the echo arm has never had (round-1
    // INFO-3: a refused pong is a degraded sync whether or not the echo
    // identifies it, and counting is the better posture; the silence at the
    // echo-mismatch return is the pre-existing gap, not this step's).
    // This gate is PURE (it only
    // reads the frame) and it defers every frame it cannot convict — including
    // absent / non-finite / implausible t2 — to the untouched t2 arm below, so
    // M-SYNCPLAY-13's release-before-the-t2-gate ordering stands verbatim.
    if (echoed === null && !SyncPlayClient.pongFallbackRoundOk(t1, pong.server_time, t4)) {
      this.consecutiveSyncRejections += 1;
      this.options.onSyncDegraded?.(this.consecutiveSyncRejections, 'rejected_pong');
      return;
    }

    // M-SYNCPLAY-13: the round is consumed the moment its pong matched, so the
    // single-flight slot releases HERE — before the t2 gate below. A pong that
    // answers our ping but omits `server_time` still completes the round trip;
    // holding the slot through that early return would stall pacing until the
    // aging escape in {@link pingTime}.
    this.lastPingSendTime = null;
    // M-SYNCPLAY-19: non-finite t2 would poison the offset average forever —
    // same drop-to-null treatment as a missing one (round stays consumed).
    // phlix-syncplay-028: finite t2 must ALSO pass the LW-050 plausibility
    // window on real-clock rounds — with t3 == t2 the estimator's rtt never
    // contains t2, so a finite-but-absurd stamp used to sail through.
    const t2 =
      typeof pong.server_time === 'number' && Number.isFinite(pong.server_time)
        ? SyncPlayClient.pongServerTimeOrReject(t1, pong.server_time)
        : null;

    if (t2 === null) {
      // LW-043 (review syncplay__asphp #3): a matched pong without a usable
      // t2 measures nothing — that is exactly the rejected-round class
      // M-SYNCPLAY-14 made observable. The silent return let a server
      // omitting (or corrupting) `server_time` look "still measuring"
      // forever. The round is still consumed and the slot released above
      // (M-SYNCPLAY-13 untouched); only the silence is cured.
      this.consecutiveSyncRejections += 1;
      this.options.onSyncDegraded?.(this.consecutiveSyncRejections, 'rejected_pong');
      return;
    }

    // The server pong has no separate response timestamp: t3 == t2.
    const accepted = this.timeSync.addSample(t1, t2, t2, t4);

    if (accepted) {
      this.consecutiveSyncRejections = 0;
      this.options.onSync?.({
        offset: this.timeSync.getOffset(),
        latency: this.timeSync.getLatency(),
        isStable: this.timeSync.isStable(),
      });
    } else {
      // M-SYNCPLAY-14: the rejection used to vanish here — `onSync` fires only
      // on acceptance, so a member whose every round trips the RTT bound got
      // no event at all and no way to tell "measuring" from "silently
      // failing". Surface the streak; the consumer owns the threshold.
      this.consecutiveSyncRejections += 1;
      this.options.onSyncDegraded?.(this.consecutiveSyncRejections, 'rejected_pong');
    }
  }

  /**
   * S-sp-017 (finding syncplay-042): disclosure line for a cardinality
   * ceiling that refused a frame. The library owns no logger and mints no
   * new callback (the ceiling is a receive-law guard, not a consumer event
   * — the refusal itself already rides `onFrameDropped('malformed')`), so
   * the ONE honest channel is the platform console, exactly once per refused
   * frame, naming the field, the ceiling and the observed count. A cap that
   * fires silently is a cap nobody can audit; a cap that never fires is free.
   */
  private static logCapFired(field: string, ceiling: number, seen: number): void {
    console.warn(
      `[phlix/syncplay] ${field} cardinality ${seen} exceeds protocol ceiling ${ceiling} — frame refused whole (S-sp-017)`,
    );
  }

  /**
   * Fold the wire's `members` into the library's array model.
   *
   * The LIVE server spelling is a DICT keyed by member id
   * (`GroupState::getState()` builds `$membersDict[$id]`; V1, unchanged since
   * the initial SyncPlay commit — see S416). The array spelling is also
   * accepted because it is this library's own output model, which re-fed
   * frames and hand-built payloads carry. Any other value (string, number,
   * null) no longer reaches this normalizer at all: S-sp-017 (finding
   * syncplay-018) moved present-but-nonsense `members` to the whole-frame
   * refusal gate in `handleGroupState` — folding it to empty was a state-
   * destructive mass `onMemberLeft`, while the kinder absent-key spelling
   * already refused. The empty-list arm below stays as the total-function
   * defensive floor for direct callers; the fold path cannot reach it.
   */
  private static normalizeMembers(members: SyncPlayMembersWire | undefined, hostId: string | null): SyncPlayMember[] {
    let list: Array<Partial<SyncPlayMember> & { id?: string }>;
    if (Array.isArray(members)) {
      // CONSOLIDATED M10 (review asphp MAJOR-1): the tolerance this normalizer
      // advertises is for the ARRAY SPELLING — and `[null]`/`[3]` used to
      // throw out of handleIncoming mid-fold with the cached group possibly
      // half-updated, violating the library's own "invalid frames are
      // ignored" law. Element-level drop now mirrors the field-level law:
      // non-object entries are skipped, nothing is defaulted into a member.
      // S-sp-017 (finding syncplay-018, LW-041a/S-syncplay-27 parity): a row
      // with no STRING id is skipped too — the arm used to MINT `id: ''`,
      // handing consumers a nameless identity the same file's group_list law
      // already refuses (two laws, one shape fact). Skips are COUNTED, not
      // silent: any dropped row surfaces once through the console with its
      // count, so a producer bug can never hide as a shortened roster.
      const kept = members.filter(
        (m) => typeof m === 'object' && m !== null && typeof m.id === 'string',
      );
      if (kept.length < members.length) {
        console.warn(
          `[phlix/syncplay] members array: ${members.length - kept.length} row(s) skipped (non-object or non-string id) — no '' mint (S-sp-017)`,
        );
      }
      list = kept;
    } else if (members && typeof members === 'object') {
      // Dict keyed by member id → array; the entry KEY is authoritative for
      // id. Was only ACCIDENTALLY safe (spreading a primitive yields garbage,
      // not a crash) — now the same explicit law as the array spelling. The
      // key is always a string, so this arm cannot mint `''` — the S-sp-017
      // id filter is array-arm-only, and s416 pins the key-wins law.
      list = Object.entries(members)
        .filter(([, value]) => typeof value === 'object' && value !== null)
        .map(([id, value]) => ({ ...value, id }));
    } else {
      list = [];
    }
    return list.map((m) => ({
      // S-sp-017 (finding syncplay-018): string by construction — the array
      // arm filters on `typeof m.id === 'string'` and the dict arm stamps
      // the (always-string) entry KEY. The ternary that used to sit here
      // MINTED `id: ''` from type-garbage rows; the mint is gone, and the
      // fuzz P4 store invariant (member.id is a string on every fold) is
      // what keeps the cast honest.
      id: m.id as string,
      name: typeof m.name === 'string' ? m.name : '',
      // is_host is derived from host_id (server also sets is_host, but host_id is authoritative).
      is_host: m.id === hostId,
      // M-SYNCPLAY-19: non-finite timestamps are garbage, not a join time.
      joined_at: typeof m.joined_at === 'number' && Number.isFinite(m.joined_at) ? m.joined_at : 0,
    }));
  }

  /**
   * phlix-syncplay-008: parse-at-the-boundary immutability law. Every object
   * ever stored in `this.group` is the SAME reference `getGroup()` returns,
   * `onState` delivers, and the next fold's roster-diff reads as `previous`
   * — pre-fix a consumer writing into a handed-out group mutated the
   * library's live model (and corrupted that diff baseline: a renamed or
   * ghost-pushed member surfaced as a false `onMemberLeft` event, a clobbered
   * position poisoned every later reader). Every internal change is a
   * whole-object REPLACE — this fold, {@link foldHostId}, and the queue fold
   * all build fresh objects and never assign a field of the stored one — so
   * freezing at the store costs the library nothing and closes the corruption
   * vector for ALL hand-out paths at once.
   *
   * Frozen scope, stated exactly (no deep-freeze overclaim): the group object
   * itself, its `members` array and every member object, and — when present —
   * its `queue` array and every queue ITEM. That is the whole consumer model:
   * `SyncPlayGroup` carries nothing else but primitives on these two arrays.
   * The one open island is each item's `media_info` — an opaque wire record,
   * shared by reference with the decoded frame; a write inside it is invisible
   * to the library's folds and the diff baseline — the library never reads
   * media_info — but it is NOT isolated from other consumers: the record is
   * part of the delivered graph, so writes there remain observable via
   * getGroup()/onState until the next store replaces the item. An assignment
   * to a frozen surface THROWS in strict-mode consumers (ESM and all
   * TS-emitted modules are strict) and is silently ignored in legacy sloppy
   * scripts — method writes like `push` on a frozen array throw in either
   * mode — either way the stored model stays pristine. The TS type stays
   * mutable (changing public type shape is another step's surface); the
   * immutability is the runtime law documented at every hand-out.
   */
  private static freezeGroup(group: SyncPlayGroup): SyncPlayGroup {
    for (const member of group.members) {
      Object.freeze(member);
    }
    Object.freeze(group.members);
    if (group.queue !== undefined) {
      for (const item of group.queue) {
        Object.freeze(item);
      }
      Object.freeze(group.queue);
    }
    return Object.freeze(group);
  }

  /**
   * Patch the cached group's `host_id` **and** recompute `members[].is_host`
   * in the same mutation (W-min119 M-SYNCPLAY-15, review `syncplay__gameux`
   * m4). `normalizeMembers` derives `is_host` from `host_id` at fold time —
   * a fold that spread the old roster after a host change left the crown on
   * the outgoing host until the next `group_state`, so a consumer rendering
   * `members[].is_host` (rather than the authoritative `host_id`) saw a
   * model that contradicted the library's own normalization law. On the
   * `:8097` host-leave path no `group_state` follows the `host_elect`
   * broadcast at all (phlix-server `SyncPlayManager.php` leave path fires
   * HOST_ELECT only), so the stale flags were otherwise permanent for the
   * cached session.
   */
  private static foldHostId(group: SyncPlayGroup, newHostId: string | null): SyncPlayGroup {
    // phlix-syncplay-008: fresh object each call, re-frozen at the store —
    // the spread reads a frozen source (free), the remapped member objects
    // are new builds that need their own freeze (freezeGroup re-applies
    // idempotently; the already-frozen queue reference rides along untouched).
    return SyncPlayClient.freezeGroup({
      ...group,
      host_id: newHostId,
      members: group.members.map((m) => ({ ...m, is_host: m.id === newHostId })),
    });
  }

  /**
   * Normalize a wire `server_time` stamp to MILLISECONDS (fix lane M-SYNCPLAY-04).
   *
   * The two carriers stamp the SAME field in DIFFERENT units — a per-carrier
   * split-brain invisible at the API:
   *  - `:8097` (phlix-server `SyncPlayManager`) stamps UNIX **seconds**: the
   *    playback_sync group echo (`SyncPlayManager.php:1506` @84e55800 `$serverTime =
   *    time();` → broadcast `:1523`), the S446 nudge echo (`:1575`), and the
   *    play/pause/seek echo fallback when the sender omitted `server_time`
   *    (`:1076/:1128/:1175` `?? time()`);
   *  - the hub relay stamps **milliseconds** @f85f48ec (`SyncPlayRelayWorker.php:1143/
   *    :1610` `self::nowMs()`), and its command echoes pass the sender's own
   *    ms stamp through `canonicalInt` (`:1535`).
   *
   * Handing a raw seconds stamp to the all-ms consumer contract
   * (`TimeSync.getAdjustedPosition`) computes `synchronizedNow − serverTime`
   * ≈ +56 years of elapsed ms and teleports the playhead — phlix-ui was
   * demonstrably burned into discarding the field entirely
   * (`src/api/syncplay.ts` `void serverTime;`).
   *
   * Parse-at-the-boundary (SPEC §4's ms law for the consumer surface, §8.4's
   * per-carrier wire quirk): epoch MAGNITUDE decides the unit. Any stamp
   * `< 1e12` is treated as seconds (×1000) — a plausible wall-clock epoch-ms
   * value has been ≥ 1e12 ever since 2001-09-09, and epoch seconds stay
   * `< 1e12` until the year 33658. Realistic stamps on either carrier decode
   * exactly; ms stamps pass through untouched. Stamps below 1000 are epoch
   * ZERO-ish garbage on either scale: the library refuses them at
   * {@link serverTimeOrNow} (CONSOLIDATED m3) — direct callers should treat a
   * `< 1000` input the same way an absent stamp is treated.
   *
   * LW-050 (review syncplay__secnet #5): this method's heuristic stays PURE
   * and UNTOUCHED — plausibility policing belongs to the single consumer
   * boundary {@link serverTimeOrNow}, where an implausible magnitude has an
   * honest fallback to take.
   */
  static serverTimeToMs(raw: number): number {
    return raw < 1e12 ? raw * 1000 : raw;
  }

  /**
   * THE shared sane-stamp decision (phlix-syncplay-049 unification): a wire
   * stamp is trusted only when it is a FINITE number, ≥ 1000, and inside one
   * of the two plausible wall-clock windows; a trusted stamp is then
   * unit-normalized via {@link serverTimeToMs}. Consumed by
   * {@link serverTimeOrNow} (the `server_time` arms with a clock-estimate
   * fallback) and by the chat envelope stamp (where the honest alternative is
   * `undefined` — the library never fabricates a send time).
   *
   * CONSOLIDATED m3 (review gameux m1): epoch-zero / negative stamps are the
   * exact "+56 years teleports the playhead" failure {@link serverTimeToMs}'s
   * docblock cites — `server_time: 0` used to fold into 0 ms and poison every
   * interpolation. No honest wall clock on EITHER carrier scale reads below
   * 1000 (that is 1970-01-01T00:16:40Z), so it reads as no trustworthy stamp
   * at all. LW-050 (review syncplay__secnet #5): the finite gate alone
   * BELIEVED any magnitude — a monotonic-uptime clock reading 9e11 "ms"
   * normalized to 9e14 (year ~30540) and teleported every interpolating
   * consumer. Trust is therefore bounded to `[1e12, SERVER_STAMP_MS_CEILING)`
   * (epoch ms, real since 2001-09, refused past 2096-11 — the open-ended arm
   * was the phlix-syncplay-001 freeze: see the constant) and `[1e9, 4e9)`
   * (epoch seconds, 2001-09 → 2096-11, the same instant once ×1000-normalized).
   * Deliberately
   * ABSOLUTE (not estimate-relative): a fake `now`-clock in tests must never
   * change what a real-epoch stamp is worth. The ≥ 1000 floor is subsumed by
   * the windows at current bounds — it is the retained m3 defense-in-depth,
   * not an independent acceptance leg.
   */
  private static saneServerStamp(raw: unknown): number | undefined {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 1000) {
      return undefined;
    }
    const plausible =
      (raw >= 1e12 && raw < SERVER_STAMP_MS_CEILING) || (raw >= 1e9 && raw < 4e9);
    return plausible ? SyncPlayClient.serverTimeToMs(raw) : undefined;
  }

  /**
   * The one `server_time` acceptance law shared by the three consumers
   * (playback / seek / playback_sync, M-SYNCPLAY-12 set): a trusted stamp per
   * {@link saneServerStamp} (FINITE, ≥ 1000, LW-050 window — unit-normalized)
   * is returned; anything else (absent, non-numeric, `1e999` → `Infinity`,
   * implausible magnitude — M-SYNCPLAY-19 / LW-050) yields the caller's honest
   * clock-estimate fallback.
   */
  private static serverTimeOrNow(raw: unknown, fallback: () => number): number {
    return SyncPlayClient.saneServerStamp(raw) ?? fallback();
  }

  /**
   * The one real-clock-era predicate for a pong round: `t1` carries a wall
   * stamp at epoch magnitude (epoch-ms `>= 1e12`, or epoch-seconds
   * `[1e9, 4e9)`). NOT the {@link saneServerStamp} windows verbatim: `t1` is
   * OUR OWN send clock, and S-sp-001 narrowed only what a RECEIVED stamp is
   * worth — an own clock past 4e12 still reads as the real era here, so its
   * `server_time` stays policed by the (now bounded) received windows. Synthetic-era rounds
   * (`t1 < 1e9` — the ratified LW-049 fall-through territory, and every
   * integer-ms test clock in the estate) keep the legacy finite-only behavior
   * bit-identically; BOTH pong hardenings that police a magnitude
   * ({@link pongServerTimeOrReject} on t2, {@link pongFallbackRoundOk} on the
   * round window) gate on this single predicate so they can never disagree
   * about which rounds they own.
   */
  private static pongRoundIsRealClock(t1: number): boolean {
    return t1 >= 1e12 || (t1 >= 1e9 && t1 < 4e9);
  }

  /**
   * phlix-syncplay-050 cure (S-sp-033): the NO-ECHO fallback arm pairs the
   * frame's `server_time` with OUR recorded send time — after the aging escape
   * in {@link pingTime} released a slot, that send time belongs to a NEWER
   * round than an old pong still in flight, so the pairing is a guess. The
   * guess is cheap to prove wrong: a pong answering THIS round carries a
   * server stamp inside the round window `t1..t4` (this arm exists for
   * same-clock pre-echo carriers — this library's own callers — where t2 is
   * literally bounded by its own round), while a straggler from a released
   * slot lands BEFORE `t1` by roughly the slot's age and seeds
   * `offset ≈ -(slot-age)` — tens of seconds negative. The estimator cannot
   * catch it: with `t3 == t2` the RTT bound reduces to `t4 - t1` and never
   * contains t2, and `isStable()` gates variance, not magnitude. Refusing the
   * out-of-window stamp is therefore the only guard on this arm.
   *
   * Scope is deliberate: the ECHO arm is exempt, because a matching echo is
   * identity-proved to this round and its out-of-window t2 is the honest clock
   * skew this estimator exists to measure (the live `:8097`/`:8804` servers
   * always echo — SPEC §5 — so healthy paths are untouched). Refusal happens
   * BEFORE the single-flight slot is consumed, mirroring the echo-mismatch law
   * at the head of {@link handleTimePong}: a frame convicted of belonging to
   * another round must not cancel the live round whose pong may still arrive.
   */
  private static pongFallbackRoundOk(t1: number, raw: unknown, t4: number): boolean {
    // Synthetic-era round: the legacy finite-only path owns it whole.
    if (!SyncPlayClient.pongRoundIsRealClock(t1)) {
      return true;
    }
    // Absent / non-numeric / non-finite t2 is NOT this gate's question — the
    // untouched t2 arm below owns it (and its counted rejection), so defer.
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      return true;
    }
    // Decode through the SAME arm the sample will use (028's seconds-vs-ms
    // promotion), so the band never convicts a scale the estimator is about to
    // normalize. A magnitude the 028 gate already refuses likewise defers — it
    // dies counted below, not twice here.
    const decoded = SyncPlayClient.pongServerTimeOrReject(t1, raw);
    if (decoded === null) {
      return true;
    }
    return decoded >= t1 && decoded <= t4;
  }

  /**
   * phlix-syncplay-028 cure: the `time_pong` t2 gate was FINITE-only, so a
   * plausible-looking-but-absurd wall stamp (the report's epoch-SECONDS
   * 1.77e9 into an epoch-ms round, or a 9e11 uptime) was believed raw. With
   * t3 == t2 the estimator's rtt never contains t2, so such a sample passes
   * every RTT bound and poisons the offset average by ~1e12 — silently, for
   * the life of the connection. On a REAL-clock round (t1 itself inside the
   * LW-050 window) t2 now rides the same consumer-bound decision every other
   * `server_time` arm uses — {@link saneServerStamp}, the accept-or-refuse
   * half of {@link serverTimeOrNow}'s seconds-vs-ms scale promotion — and an
   * out-of-window magnitude yields null: the counted rejection path (LW-043),
   * refusing the sample WITHOUT writing state or firing a callback it
   * shouldn't. Synthetic-era rounds (t1 < 1e9 — the ratified LW-049
   * fall-through territory, and every integer-ms test clock in the estate)
   * keep the legacy finite-only behavior bit-identically.
   *
   * phlix-syncplay-029 cure (S-sp-026): the decode used to route through
   * `serverTimeOrNow` with a NaN-producing fallback and then test the result
   * with `Number.isNaN`, which smuggled a SECOND refusal marker through a
   * `number` channel — an in-band sentinel that is simultaneously a timestamp
   * and "no timestamp". `null` was already the honest spelling of that verdict
   * (both callers read it that way), so the sentinel is gone: {@link
   * saneServerStamp} answers `undefined` one level down and this helper
   * returns `number | null` with no NaN ever crossing a boundary. A future
   * magnitude comparison can no longer be handed NaN and answer "false" for
   * every window at once, which is how the 028 gate would have quietly
   * widened itself.
   */
  private static pongServerTimeOrReject(t1: number, raw: number): number | null {
    if (SyncPlayClient.pongRoundIsRealClock(t1)) {
      return SyncPlayClient.saneServerStamp(raw) ?? null;
    }
    return raw;
  }

  /**
   * Normalize the `group.queue` array a `group_state` frame carries
   * (M-SYNCPLAY-06: this handler used to drop the field entirely). Producer
   * coordinates and per-carrier item fields are documented on
   * {@link PlaybackQueueItem}. The narrowing follows the house idiom of
   * {@link normalizeMembers}: defensive per-field coercion, nothing invented.
   * A frame WITHOUT a `queue` key (only hand-built frames omit it — both live
   * producers always emit it, possibly `[]`) yields `undefined`; the library
   * never fabricates an empty queue for a frame that carried none. Per-item
   * optional fields are WRITE-WHEN-PRESENT (syncplay-027, S-sp-025): a field
   * that fails its guard is left ABSENT from the model instead of being
   * materialized with an `undefined` value, so the narrowed item mirrors the
   * wire's honesty — the `:8804` relay carrier that omits `added_at`/`added_by`
   * yields items on which those keys simply do not exist.
   *
   * S-sp-012 (finding syncplay-010): the input is `unknown`, not a cast
   * payload — the array gate below IS the shape validation, so both callers
   * hand over the raw wire value and this normalizer owns its own typing.
   */
  private static normalizeQueue(queue: unknown): PlaybackQueueItem[] | undefined {
    if (!Array.isArray(queue)) {
      return undefined;
    }
    // CONSOLIDATED M10: element-level drop per the normalizeMembers law —
    // surviving items keep their ORDER (a queue is positional).
    const items = queue.filter((item) => typeof item === 'object' && item !== null);
    return items.map((item) => {
      const normalized: PlaybackQueueItem = {
        media_id: typeof item.media_id === 'string' ? item.media_id : '',
      };
      if (typeof item.media_info === 'object' && item.media_info !== null) {
        normalized.media_info = item.media_info as Record<string, unknown>;
      }
      // M-SYNCPLAY-19: finite-only numerics through the queue normalizer too.
      if (typeof item.added_at === 'number' && Number.isFinite(item.added_at)) {
        normalized.added_at = item.added_at;
      }
      if (typeof item.added_by === 'string' || item.added_by === null) {
        normalized.added_by = item.added_by;
      }
      return normalized;
    });
  }

  /**
   * Narrow the `nudge` object a DIRECTED `playback_sync` frame carries
   * (M-SYNCPLAY-08: this handler used to drop it, stranding the server's
   * S446 soft-correction channel at the library boundary). Producer law and
   * per-field coordinates are documented on {@link PlaybackSyncNudge}; the
   * only emitter is phlix-server `SyncPlayManager.php:1569-1585` (@84e55800).
   * The narrowing follows the house idiom of {@link normalizeQueue}:
   * defensive per-field coercion, nothing invented. A frame WITHOUT the
   * `nudge` key (the group echo and every hub-relay frame) yields
   * `undefined`; the library never fabricates a correction for a frame that
   * carried none. A non-object `nudge` on a hand-built frame degrades to
   * `undefined` too (drop-the-garbage, keep-the-state).
   */
  private static normalizeNudge(
    nudge: unknown,
  ): PlaybackSyncNudge | undefined {
    if (typeof nudge !== 'object' || nudge === null) {
      return undefined;
    }
    const raw = nudge as Partial<PlaybackSyncNudge>;
    // M-SYNCPLAY-19: every numeric here feeds rate/drift math — finite-only.
    // CONSOLIDATED m2 (review exploiter m2 / secnet m2): FINITE is not
    // DOMAIN — `suggested_rate: 1e9` used to flow straight into consumer
    // playRate. Clamp-every-read on the nudge numerics now: the only honest
    // rate band is the server's own `1 ± NUDGE_RATE_STEP(0.1)` law
    // (phlix-server GroupState.php:179 @c904aa4d, @ the cites on
    // PlaybackSyncNudge),
    // and tolerance/cooldown are non-negative ms or they are not those
    // fields. Out-of-domain values DROP — under the S-sp-025 write-when-present
    // law (syncplay-027) a drop leaves the key ABSENT from the model, exactly
    // like the drop-the-garbage arm a non-finite value already took.
    const normalized: PlaybackSyncNudge = {};
    const driftMs = SyncPlayClient.finiteOrUndefined(raw.drift_ms);
    if (driftMs !== undefined) {
      normalized.drift_ms = driftMs;
    }
    if (raw.direction === 'behind' || raw.direction === 'ahead') {
      normalized.direction = raw.direction;
    }
    const suggestedRate = SyncPlayClient.nudgeRateOrUndefined(raw.suggested_rate);
    if (suggestedRate !== undefined) {
      normalized.suggested_rate = suggestedRate;
    }
    const toleranceMs = SyncPlayClient.nonnegOrUndefined(raw.tolerance_ms);
    if (toleranceMs !== undefined) {
      normalized.tolerance_ms = toleranceMs;
    }
    const cooldownMs = SyncPlayClient.nonnegOrUndefined(raw.cooldown_ms);
    if (cooldownMs !== undefined) {
      normalized.cooldown_ms = cooldownMs;
    }
    return normalized;
  }

  /**
   * Boundary coercion for wire strings (W-min124 M-SYNCPLAY-19, review
   * `syncplay__secnet` MINOR-3): `?? fallback` only catches null/undefined, so
   * a hub-relay bug or hostile relay could flow a NUMBER or OBJECT into fields
   * typed `string`/`string | null` — the model then lies and every
   * `=== hostId`-style derivation silently breaks. Non-strings fall back
   * exactly like an absent field did before.
   */
  private static strOr(value: unknown, fallback: string): string {
    return typeof value === 'string' ? value : fallback;
  }

  private static strOrNull(value: unknown): string | null {
    return typeof value === 'string' ? value : null;
  }

  /**
   * Numeric counterpart of {@link strOr} (M-SYNCPLAY-19): `JSON.parse` happily
   * yields `Infinity` for `1e999` and it passes a bare `typeof === 'number'`
   * check, then flows into player sinks (`currentTime = Infinity` throws in
   * browsers) and poisons the TimeSync offset average. Only FINITE numbers
   * are accepted; anything else takes the documented fallback.
   */
  private static finiteOr(value: unknown, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  }

  private static finiteOrUndefined(value: unknown): number | undefined {
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  }

  /**
   * The ONE boolean-flag acceptance law for the fold handlers
   * (phlix-syncplay-049 cure, S-sp-026). A flag key that is PRESENT must BE a
   * boolean; `undefined` is the caller's verdict of "refuse this frame". An
   * ABSENT flag is not malformed — it is a frame that never made the claim
   * (both live producers always stamp theirs, so absence is hand-built/corrupt
   * envelope territory), and it takes the caller's honest `whenAbsent` default
   * exactly as before this step.
   *
   * The reason this lives in one helper is the finding's own complaint: the
   * same coercion had TWO laws in this file. `handlePlaybackSync` read a
   * present-but-non-boolean `is_playing` as `false`, which is not a neutral
   * default — `false` means PAUSED, so a garbage flag DESTRUCTIVELY paused the
   * room through `onPlaybackSync`, while `handleTyping` read the identical
   * shape as `false` on a field where `false` is merely the quiet arm. One
   * law, read by both arms: refuse the frame whole through the estate's
   * `onFrameDropped('malformed')` lane (LW-044 family) rather than invent a
   * room state no producer sent. `null` is refused on purpose: JSON carries
   * `null` and it is not a boolean; only `undefined` is absence, which is
   * precisely how `JSON.stringify` drops an optional key from the wire.
   */
  private static flagOrReject(value: unknown, whenAbsent: boolean): boolean | undefined {
    if (value === undefined) {
      return whenAbsent;
    }
    return typeof value === 'boolean' ? value : undefined;
  }

  /**
   * Nudge rate domain (CONSOLIDATED m2): the server's only emitted values are
   * `1 ± 0.1`, so anything outside `[0.9, 1.1]` has no honest producer and
   * reads as absent. A future band change is a WIRE-LAW edit: widen here only
   * together with the SPEC §4 nudge section (never silently).
   */
  private static nudgeRateOrUndefined(value: unknown): number | undefined {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0.9 || value > 1.1) {
      return undefined;
    }
    return value;
  }

  /** Finite AND non-negative ms (CONSOLIDATED m2): tolerance/cooldown domain. */
  private static nonnegOrUndefined(value: unknown): number | undefined {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return undefined;
    }
    return value;
  }

  /**
   * The `null` twin of {@link nonnegOrUndefined} — and the duration-domain
   * parse for the `group_state` fold. phlix-syncplay-048 (FUZZ R-004): a
   * finite NEGATIVE `current_media_duration` has no honest producer, and
   * because every ceiling law in this client is keyed `duration > 0`
   * ({@link clampedPosition}, {@link positionOrDrop}), storing one would
   * silently disarm the position clamp while advertising a bogus duration to
   * every `onState` consumer. The boundary treats it exactly like an absent
   * field (`null` = duration unknown, the documented LW-042 shape). Zero
   * stays honest: a freshly-created room genuinely reports 0 (fold-pinned).
   */
  private static nonnegOrNull(value: unknown): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return null;
    }
    return value;
  }

  /**
   * Inbound-position acceptance law (CONSOLIDATED m2 + the M6 clamp arm made
   * executable + S-sp-034): finite, never negative (no honest producer for a
   * <0 position — that frame class already refuses the 0-teleport family, the
   * sign is the same question), and clamped to {@link clampDuration} — the
   * last-known POSITIVE duration cached for the current media id, NOT the raw
   * model field, so a one-shot `duration: 0` fold no longer disarms the clamp
   * (finding syncplay-047). A frame that NAMES a different media id (a string
   * `current_media_id` claim) is not clamped by a duration belonging to
   * another item (finding syncplay-048, the stale backward-shove); a frame
   * with no claim — or a non-string one, which makes no claim — keeps the
   * cached clamp, so absence is no disarm vector: the field bypasses the
   * clamp only for a frame that actively NAMES a foreign media (a
   * carrier-chosen escape by design, r1 info). The
   * SPEC §5/M6 consumer clamp duty is inherited by every wrapper that
   * delegates here. `null` = garbage; each caller drops the frame via its
   * existing precedent.
   */
  private positionOrDrop(value: unknown, mediaClaim?: unknown): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return null;
    }
    const cached = this.clampDuration;
    if (
      cached !== null &&
      value > cached.duration &&
      (typeof mediaClaim !== 'string' || mediaClaim === cached.mediaId)
    ) {
      return cached.duration;
    }
    return value;
  }

  /**
   * `group_state` fold position law (LW-042, review `syncplay__crossfe` #4):
   * the SAME bounds {@link positionOrDrop} enforces on command frames — floor
   * at 0, ceiling at the fold's clamp ceiling (the {@link clampDuration}
   * cache after its fold-time update, S-sp-034) — applied as CLAMPS instead of
   * drops. Commands refuse garbage because a malformed command has no honest
   * producer; the state fold repairs instead, because §10.2's join-adoption
   * law feeds the folded `playback_position` verbatim to every player — a
   * dropped state would freeze the whole room on an entry frame, while a
   * clamped one is honest UX. Non-finite garbage keeps the ratified fallback 0
   * (M-SYNCPLAY-19 law, re-pinned); a null ceiling (no positive duration
   * cached for this fold's media id) invents no clamp.
   */
  private static clampedPosition(value: unknown, duration: number | null): number {
    const position = SyncPlayClient.finiteOr(value, 0);
    if (position < 0) {
      return 0;
    }
    if (duration !== null && duration > 0 && position > duration) {
      return duration;
    }
    return position;
  }

  /**
   * Membership-check `playback_state` against the canonical four (SPEC §4,
   * `PlaybackState` in `messages.ts`); anything else degrades to `'stopped'`
   * (M-SYNCPLAY-19). A cast through this guard is the difference between a
   * consumer `switch` that always lands on a real case and one that matches
   * nothing while the model claims `PlaybackState`.
   */
  private static playbackState(value: unknown): PlaybackState {
    return value === 'playing' || value === 'paused' || value === 'buffering' || value === 'stopped'
      ? value
      : 'stopped';
  }

  /**
   * `GROUP_STATE` fold. Reads the {@link GroupStatePayload} shape only AFTER
   * the `group` object gate (S-sp-012, finding syncplay-010) — the pre-cure
   * `msg as Partial<GroupStatePayload>` named the payload for a frame no
   * check had accepted.
   */
  private handleGroupState(msg: RawMessage): void {
    // S-syncplay-17 (finding phlix-syncplay-020, SPEC §10.1): the intended-
    // membership gate runs BEFORE any shape work or side effect. After a
    // VOLUNTARY leave, an in-flight `group_state` echo for the room just left
    // must not re-adopt it — refusal follows the LW-044 whole-frame lane
    // ('malformed' is the estate vocabulary for a frame this client will not
    // attribute), reaching neither the store, onState, the roster diff, nor
    // the c03 mismatch probe. Only joinGroup()/createGroup() re-arm.
    if (!this.intendsMembership) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // S-sp-012: the shape gate runs FIRST, and the payload is assembled from
    // the validated value — never asserted onto the frame. Every field below
    // still rides its own parse-at-the-boundary guard; the typed local is the
    // compile-time tie, not a validation shortcut.
    const rawGroup = msg.group;
    if (typeof rawGroup !== 'object' || rawGroup === null) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    const payload: GroupStatePayload = { group: rawGroup };
    // `your_id` is write-when-present (the S-sp-025 idiom): only a validated
    // string enters the payload; anything else stays absent, exactly as the
    // two readers below already arm for it.
    if (typeof msg.your_id === 'string') {
      payload.your_id = msg.your_id;
    }
    const group = payload.group;

    // LW-041a (review syncplay__asphp #2): `group_id` IS the room's identity.
    // Folding a non-string one to '' minted a nameless room in the model that
    // every `group_id ===` derivation then shared — a garbage frame silently
    // re-anchored the client into a phantom state. Both live servers mint
    // `sp_*` strings, so a non-string group_id has NO honest producer: refuse
    // the frame whole (the strOr fold below still serves every adjacent
    // field); the cached group and onState stay untouched.
    if (typeof group.group_id !== 'string') {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }

    // phlix-syncplay-029 (LW-041a precedent) + S-sp-017 (findings
    // syncplay-018 / syncplay-042): the `members` KEY is the roster's
    // presence, AND a present value must be a COLLECTION. Folding a frame
    // that OMITS it fell to normalizeMembers' empty-list arm, and the
    // M-SYNCPLAY-16 same-room diff below then fired onMemberLeft for EVERY
    // previous member — one key-omitting frame silently emptied the room
    // model — and folding a present-but-NONSENSE one ('m' / 5 / null, the
    // syncplay-018 class) did the exact same damage, which inverted the law:
    // the kinder (absent) spelling refused while the destructive one folded.
    // Both live producers always emit the key AS A DICT (server
    // GroupState.php::getState() seeds $membersDict and emits 'members' on
    // every fold — 262f01d3 :1102/:1116; hub SyncPlayRelayWorker.php::
    // canonicalGroupPayload seeds $members and emits 'members' — b7ad2a3e
    // :2131/:2147), and SPEC §4 spells members as a REQUIRED dict on
    // syncplay_group_state — so an omitted key OR a present-but-not-array-
    // and-not-dict value has NO honest producer: both refuse the frame whole.
    // The honest zero-member spellings [] / {} are present collections that
    // fold untouched (presence check, not a truthiness check — the
    // M-SYNCPLAY-12 doctrine). syncplay-042 rides the same gate: a roster
    // LONGER than the named protocol ceiling MAX_MEMBERS_PER_FRAME is
    // allocation-DoS bait (server caps are policy, not a wire guarantee, and
    // hub-relay feeds forward whatever the carrier held), refused whole with
    // a console.warn disclosing the firing ceiling — a silent trim is a cap
    // nobody can audit. Like LW-041a: cached group and onState stay
    // untouched, and no side effect runs — not the room-change seek cancel,
    // not the roster diff, not the store.
    const membersWire = group.members;
    const membersCount = Array.isArray(membersWire)
      ? membersWire.length
      : typeof membersWire === 'object' && membersWire !== null
        ? Object.keys(membersWire).length
        : -1;
    if (membersCount < 0) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    if (membersCount > MAX_MEMBERS_PER_FRAME) {
      SyncPlayClient.logCapFired('members', MAX_MEMBERS_PER_FRAME, membersCount);
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // The `queue` arm of the same ceiling law (syncplay-042): a group_state
    // MAY omit queue (hand-built frames do — normalizeQueue's ratified
    // undefined), so only a PRESENT array is measured. Checked here, before
    // the stamp guard and the room-change seek cancel, so the refusal stays
    // pure — no side effect has run yet at this point in the handler.
    if (Array.isArray(group.queue) && group.queue.length > MAX_QUEUE_ITEMS_PER_FRAME) {
      SyncPlayClient.logCapFired('queue', MAX_QUEUE_ITEMS_PER_FRAME, group.queue.length);
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }

    // M-SYNCPLAY-19 + LW-041a: read once, reuse below and in the room-change
    // check so the comparison and the stored model can never disagree.
    const groupId = group.group_id;
    const hostId = SyncPlayClient.strOrNull(group.host_id);

    // S-syncplay-25 (finding phlix-syncplay-030, SPEC §10.1): the opportunistic
    // monotonic-stamp guard. Runs AFTER the membership gate (c17) and the three
    // shape gates, and BEFORE every
    // fold side effect (room-change seek cancel, store, roster diff, onState,
    // mismatch probe) so a refusal is pure. RULING, honest about its evidence:
    // the envelope `timestamp` is minted server-side at emit by BOTH live
    // producers — phlix-server Messages::frame() strips any payload copy and
    // stamps microtime-ms on every frame, phlix-hub SyncPlayRelayWorker::
    // canonicalFrame() does the same with Clock::unixMs() — so within one
    // server's clock it is a send-time ordering, not a client-forgeable
    // claim. It is OPTIONAL on the wire (BaseMessage), so the guard is
    // opportunistic: drop ONLY when both sides carry a
    // TRUSTED stamp (saneServerStamp), the watermark belongs to THIS room,
    // and the incoming stamp sits more than STATE_STAMP_CLOCK_STEP_TOLERANCE_MS
    // below it. Absent/untrusted on EITHER side → adopt (absence is never
    // evidence of staleness); EQUAL or within-tolerance-older → adopt — the
    // strict `>` below is the boundary that CANNOT drop a fresher state,
    // because same-millisecond refreshes are real on ms clocks and a sustained
    // clock step is carried forward by the watermark-follows write below.
    // Refusal is whole-frame: 'malformed' is the estate vocabulary for a frame
    // this client will not attribute (LW-044 precedent, c17/c24 carriers).
    const stampMs = SyncPlayClient.saneServerStamp(msg.timestamp);
    if (
      stampMs !== undefined &&
      this.stateFoldStamp !== null &&
      this.stateFoldStamp.groupId === groupId &&
      this.stateFoldStamp.stampMs - stampMs > STATE_STAMP_CLOCK_STEP_TOLERANCE_MS
    ) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }

    // Room change mid-window (R-SYNCPLAY-03): joinGroup(B) while a seek
    // coalescing window from room A is still open would otherwise flush A's
    // pending target stamped with B's group_id — the same "belongs to the
    // room we are leaving" law leaveGroup/onDisconnect already enforce.
    // A SAME-group re-delivery is a state refresh, not a room change: the
    // window must survive it (pinned in seekCoalescing.test).
    if (this.group !== null && this.group.group_id !== groupId) {
      this.cancelSeekCoalescing();
      // S-sp-034 r1 (minor): the room-scoped clamp ceiling leaves with the
      // room HERE too — a fold-driven swap never passes through leaveGroup/
      // onDisconnect/destroy, and a new room that reuses the same media-id
      // string must not inherit the old room's cached duration (the same
      // 048 stale-shove class). A positive duration on THIS fold re-keys
      // the cache below, so the new room's own ceiling still applies.
      this.clampDuration = null;
    }

    // M-SYNCPLAY-16: the roster diff belongs to THIS fold — capture the
    // outgoing model before replacing it (the same-stateful-fold idea the
    // review called "one cheap" — four platforms were re-implementing it).
    const previous = this.group;

    // Normalize members (dict on the live wire; array tolerated — S416) and
    // derive is_host from host_id (server includes is_host on members, but
    // host_id is authoritative).
    const members = SyncPlayClient.normalizeMembers(group.members, hostId);

    // LW-042 + phlix-syncplay-048: the read is a DURATION-domain parse — a
    // forged negative folds to null exactly like an absent field. S-sp-034
    // (findings syncplay-047/-048) then keys the clamp to a PER-MEDIA-ID
    // cache of the last-known POSITIVE duration: a positive fold duration
    // re-keys the cache to THIS fold's media id; a zero/unknown fold duration
    // keeps the cache only while the media id is unchanged (a one-shot
    // `duration: 0` no longer disarms the clamp) and drops it when the id
    // changes (a stale duration can no longer shove an honest new-media
    // position backward). The model fields below keep the honest wire values
    // — no event-shape change; only the clamp ceiling reads the cache.
    const mediaId = SyncPlayClient.strOrNull(group.current_media_id);
    const duration = SyncPlayClient.nonnegOrNull(group.current_media_duration);
    if (duration !== null && duration > 0) {
      this.clampDuration = { mediaId, duration };
    } else if (this.clampDuration === null || this.clampDuration.mediaId !== mediaId) {
      this.clampDuration = null;
    }

    // phlix-syncplay-008: frozen at the store — this object is handed to
    // onState and returned by getGroup() by reference, and it becomes the
    // next fold's `previous` diff baseline. Optional fields are stamped
    // WRITE-WHEN-PRESENT (syncplay-027, S-sp-025): a value the boundary
    // coercion rejected is left absent from the model, not materialized as
    // `undefined`, so the fold mirrors the frame's honesty.
    const folded: SyncPlayGroup = {
      group_id: groupId,
      group_name: SyncPlayClient.strOr(group.group_name, ''),
      members,
      host_id: hostId,
      current_media_id: mediaId,
      current_media_duration: duration,
      playback_position: SyncPlayClient.clampedPosition(
        group.playback_position,
        this.clampDuration?.duration ?? null,
      ),
      playback_state: SyncPlayClient.playbackState(group.playback_state),
    };
    const memberCount = SyncPlayClient.finiteOrUndefined(group.member_count);
    if (memberCount !== undefined) {
      folded.member_count = memberCount;
    }
    const queue = SyncPlayClient.normalizeQueue(group.queue);
    if (queue !== undefined) {
      folded.queue = queue;
    }
    const createdAt = SyncPlayClient.finiteOrUndefined(group.created_at);
    if (createdAt !== undefined) {
      folded.created_at = createdAt;
    }
    const lastActivityAt = SyncPlayClient.finiteOrUndefined(group.last_activity_at);
    if (lastActivityAt !== undefined) {
      folded.last_activity_at = lastActivityAt;
    }
    this.group = SyncPlayClient.freezeGroup(folded);

    // S-sp-031 (finding syncplay-038) SUPERSESSION law: an open window's
    // pending seek is dropped when THIS accepted fold's position has reached
    // or passed the pending target — the room is already where (or beyond)
    // the burst wanted to go, so the trailing frame would be a ghost-seek
    // dragging it back. Directional, so backward seeks are covered by the
    // same crossing: the target supersedes the pending intent once the
    // folded position is at-or-past `to` FROM THE DIRECTION OF `from`
    // (forward seek: position >= to; backward seek: position <= to). Runs
    // AFTER the store (the comparison is against the folded, clamped model,
    // which is what every other consumer of playback_position sees) and
    // BEFORE the roster diff / onState, so a consumer that seeks from inside
    // its onState callback merges into a DEAD window — its next sendSeek is
    // a fresh leading edge, not a silent late merge. A room-change fold
    // above already cancelled, so surviving pending means a SAME-room
    // refresh: the window otherwise keeps flushing (R-SYNCPLAY-03 pin for
    // the not-past case stays green — position 0 vs pending to=7000).
    const pending = this.pendingSeek;
    if (pending !== null) {
      const position = this.group.playback_position;
      const superseded =
        pending.to >= pending.from ? position >= pending.to : position <= pending.to;
      if (superseded) {
        this.cancelSeekCoalescing();
      }
    }

    // S-syncplay-25: the watermark follows every ADOPTED trusted stamp, in
    // BOTH directions — adopting a within-tolerance older stamp moves the
    // guard with a stepped server clock (a room must never freeze behind a
    // watermark from the old epoch). An absent/untrusted adopted stamp never
    // writes and never lowers the watermark; it clears the slot only when it
    // belongs to a different room (the slot always describes the LAST
    // adopted fold: a stale replay of a room we are no longer folded into is
    // not the convicted class, and a junk stamp must not strand a live
    // watermark that would never be trusted again anyway).
    if (stampMs !== undefined) {
      this.stateFoldStamp = { groupId, stampMs };
    } else if (this.stateFoldStamp !== null && this.stateFoldStamp.groupId !== groupId) {
      this.stateFoldStamp = null;
    }

    // M-SYNCPLAY-16: fire `onMemberLeft` for members this SAME room lost
    // since the previous fold. A room switch (different cached group_id) is
    // us leaving, not them leaving — no events. Joins are NOT diffed: they
    // already arrive as INFO frames (handleInfo), and a second announcement
    // path here would double-fire the same member (SPEC §6 event taxonomy).
    if (previous !== null && previous.group_id === groupId) {
      const present = new Set(members.map((m) => m.id));
      for (const m of previous.members) {
        if (!present.has(m.id)) {
          this.options.onMemberLeft?.({ id: m.id, name: m.name });
        }
      }
    }

    // `your_id` is surfaced VERBATIM and the CLASS reconciles nothing on its
    // own initiative: silently rewriting the id on first sight would mask the
    // ghost-identity class instead of naming it (SPEC §9; coupling law +
    // mismatch UX documented on {@link SyncPlayClientOptions.memberId}).
    // Consumers own the `yourId === getMemberId()` assertion — and since
    // S-syncplay-03 they own it through a seam instead of a hand-rolled
    // compare: the post-onState `onIdentityMismatch` hook NAMES every
    // contradicting stamp, `adoptServerIdentity` is the enforcement hand
    // (SPEC §9.2's consumer-adopts-it path, first-class).
    this.options.onState?.(
      this.group,
      typeof payload.your_id === 'string' ? payload.your_id : undefined,
    );

    // S-syncplay-03 (finding phlix-syncplay-003, High): a server-stamped
    // `your_id` that contradicts the current identity is the ghost-identity
    // class SPEC §9.2 names — observable now, and enforceable through the
    // seam, but NEVER acted on here: adoption stays consumer-driven (the
    // method docblock carries the full law). Fires AFTER this frame's
    // onState (c14 onNudge-after-onPlaybackSync ordering precedent, same
    // frame, once per redelivery). A non-string/absent `your_id` is not a
    // contradiction (undefined = hand-built frames only); reaching this line
    // at all means the c24 members-refusal and the LW-041a group_id guard
    // passed, so a REFUSED frame never fires it (refusal purity).
    const serverYourId = payload.your_id;
    if (typeof serverYourId === 'string' && serverYourId !== this.memberId) {
      this.options.onIdentityMismatch?.(serverYourId, this.memberId);
    }
  }

  private handlePlayback(type: 'play' | 'pause', msg: RawMessage): void {
    // LW-044 (SPEC §4 Grouped-delivery law): command fan-out carries no
    // group_id — membership is implicit in the broadcast. A client with no
    // room receiving one is post-leave in-flight delivery: unattributable,
    // refused whole like any other garbage identity frame.
    if (this.group === null) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // S-sp-008 (finding syncplay-006): the LW-041b identity law now covers
    // COMMAND frames too. Pre-fix the non-string fold (`: undefined`) fed
    // ONLY the echo comparison below and was never gated, so a carrier that
    // strips `member_id` delivered the command as if a peer sent it —
    // echo-suppression defeatable at the seam. Both live servers always
    // stamp a string member_id (verified: phlix-server SyncPlayManager.php
    // rebroadcast blocks; hub :8804 forwards it), so refusing an
    // identity-less command is patch-level and healthy consumers are
    // unaffected.
    if (typeof msg.member_id !== 'string') {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    const senderId = msg.member_id;
    // Ignore our own echoed command (the server excludes the sender, but be safe).
    // SECURITY (see SPEC §9.1): suppression keys on `member_id`, so this is safe
    // ONLY because the server is expected to set the true (authenticated) sender
    // id on rebroadcast. If the server did not overwrite it, a peer spoofing our
    // id could make us silently drop a legitimate command. The client cannot
    // defend against this alone — it depends on the §9 server-set sender id.
    if (senderId === this.memberId) {
      return;
    }
    // M-SYNCPLAY-12 (parse-don't-validate): a frame without a finite numeric
    // `position` has NO honest producer — both live servers always stamp a
    // number — so it is malformed. Pre-fix it defaulted to 0 and emitted a
    // concrete jump-to-00:00 command the whole group obeys; the boundary now
    // refuses the frame instead. (A real 0 is finite and passes: this is a
    // type/presence check, not a truthiness check.)
    const position = this.positionOrDrop(msg.position, msg.current_media_id);
    if (position === null) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    const serverTime = SyncPlayClient.serverTimeOrNow(
      msg.server_time,
      () => this.getSynchronizedTime(),
    );
    this.options.onPlaybackCommand?.({ type, position, serverTime });
  }

  private handleSeek(msg: RawMessage): void {
    // LW-044: grouped-delivery law — see handlePlayback for the rationale.
    if (this.group === null) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // S-sp-008 (finding syncplay-006): see handlePlayback — same law on the
    // seek arm. A stripped/non-string member_id is refused+logged, never
    // applied as locally-originated.
    if (typeof msg.member_id !== 'string') {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    const senderId = msg.member_id;
    // SECURITY (see SPEC §9.1): same dependency as handlePlayback — keying
    // echo-suppression on `member_id` is safe ONLY because the server sets the
    // true authenticated sender id on rebroadcast; a spoofed id would otherwise
    // let a peer suppress our legitimate seeks.
    if (senderId === this.memberId) {
      return;
    }
    // M-SYNCPLAY-12: malformed seek positions (missing / non-numeric /
    // non-finite) drop the frame — same law as handlePlayback; defaulting to
    // 0 rewound the group to 00:00 on a frame no server would ever emit.
    const position = this.positionOrDrop(msg.to_position, msg.current_media_id);
    if (position === null) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    const serverTime = SyncPlayClient.serverTimeOrNow(
      msg.server_time,
      () => this.getSynchronizedTime(),
    );
    this.options.onPlaybackCommand?.({ type: 'seek', position, serverTime });
  }

  /**
   * HOST_ELECT handler. LW-047 (review syncplay__crossfe): the `group ===
   * null` fall-through to `onHostChanged` below is DELIBERATE and ratified —
   * host_elect is the NAMED EXCEPTION to the grouped-delivery law (SPEC §4,
   * landed with LW-044 in `9268b66`): the frame carries no `group_id` to
   * scope by, there is no cached group to fold, and banner-style consumers
   * ("host X now leads") act on the announced id alone. A future consistency
   * sweep must NOT silence this path; see test/reviewWave11L10.test.ts.
   */
  /**
   * `HOST_ELECT` arm. S-sp-012: the {@link HostElectPayload} fields are read
   * as `unknown` off the raw record and narrowed by the guards that already
   * owned them — no pre-validation `as Partial<...>` cast.
   */
  private handleHostElect(msg: RawMessage): void {
    // CONSOLIDATED m1 (review asphp MINOR-1, secnet m1): `?? null` admitted
    // ANY JSON value into `host_id: string | null` — a number or object then
    // silently killed every `=== hostId` derivation and `isHost()` forever.
    // The M-SYNCPLAY-19 string law now covers this site like the rest of the
    // boundary (and a genuinely absent/null elected_id still means "no
    // host", unchanged).
    // S-sp-012: field view keyed by HostElectPayload (see `fields`).
    const elect = SyncPlayClient.fields<HostElectPayload>(msg);
    const newHostId = SyncPlayClient.strOrNull(elect.elected_id);
    if (this.group !== null) {
      // M-SYNCPLAY-03 (review `syncplay__crossfe` m3, ghost half): BOTH live
      // producers emit `host_elect` only on the host-LEAVE path, and on that
      // path `elected_by` IS the departing member's id (the same broadcasts
      // the {@link HostElectPayload} docblock pins: phlix-server
      // `SyncPlayManager.php:941-944` @814369eb, phlix-hub
      // `SyncPlayRelayWorker.php:2073-2075` @f26eecad). The `:8097` surface broadcasts
      // no follow-up state, so pre-fix the departed host stayed a permanent
      // ghost in the cached roster. Drop it; the `foldHostId` below already
      // fixed the crown (W-min119 M-SYNCPLAY-15). Self-eviction guard: a
      // frame that removes OUR own id has no honest producer (we would be
      // disconnected, not electing), so the cached roster keeps us no matter
      // what garbage `elected_by` carries.
      const departed =
        typeof elect.elected_by === 'string' && elect.elected_by !== ''
          ? elect.elected_by
          : null;
      let group = this.group;
      const remaining =
        departed !== null && departed !== this.memberId
          ? group.members.filter((m) => m.id !== departed)
          : group.members;
      if (remaining.length !== group.members.length) {
        const gone = group.members.find((m) => m.id === departed);
        group = { ...group, members: remaining };
        this.group = SyncPlayClient.foldHostId(group, newHostId);
        // CONSOLIDATED m16 (review asphp MINOR-4): the eager eviction used to
        // swallow the departure — roster-diff `onMemberLeft` could never fire
        // for host departures on EITHER carrier, making the lib's leave
        // signal strictly worse than the hand-rolled diffs it replaced. Fire
        // it where the eviction ACTUALLY removed a member, before
        // `onHostChanged` so wrappers see the roster change first (same
        // fold-then-announce order as handleGroupState).
        if (gone !== undefined) {
          this.options.onMemberLeft?.({ id: gone.id, name: gone.name });
        }
        this.options.onHostChanged?.(newHostId);
        return;
      }
      // S-syncplay-41 (finding phlix-syncplay-052): the same-host no-op
      // guard. The wire carries NO per-frame dedupe/sequence field (§4
      // known limits; §10.1's stamp ordering is an ordering law, not frame
      // identification), so a duplicate `host_elect` re-announcing the
      // CURRENT host parses identically to a fresh election. The fold would
      // be content-idempotent, but the ANNOUNCE is not: `onHostChanged`
      // drives privilege repaints, and pre-guard a replay fired it with the
      // unchanged id. Only a genuine `newHostId !== group.host_id`
      // transition reaches the fold and the announce; a same-host replay is
      // a whole no-op (no store write, no callback). Placement is
      // deliberate: AFTER the shape gates and the eviction branch above (a
      // roster-shrink elect is a real change by construction and keeps its
      // fire), and it never touches the `group === null` fall-through
      // below — the LW-047 named exception has no cached host to compare
      // against and announces regardless.
      if (newHostId === group.host_id) {
        return;
      }
      this.group = SyncPlayClient.foldHostId(group, newHostId);
    }
    this.options.onHostChanged?.(newHostId);
  }

  /**
   * `INFO` arm. S-sp-012: every {@link InfoPayload} field is read as
   * `unknown` off the raw record and enters the model only through its
   * `typeof` guard — the pre-cure `as Partial<...>` cast is gone.
   */
  private handleInfo(msg: RawMessage): void {
    // S-sp-012: field view keyed by InfoPayload (see `fields`).
    const info = SyncPlayClient.fields<InfoPayload>(msg);
    // A member JOIN arrives as INFO carrying member_id + member_name — the
    // server does NOT emit a dedicated member_joined type.
    // LW-044 (named exception pair, SPEC §4): a join announcement is
    // room-scoped — an ungrouped receiver has no room to announce into, and
    // the roster cannot be merged with a null group; the announcement is
    // skipped (not drop-reported: the frame's message half may still be
    // legitimately delivered below). The message branch has honest
    // ungrouped producers (server maintenance/shutdown chatter) and stays
    // live.
    if (
      this.group !== null &&
      typeof info.member_id === 'string' &&
      typeof info.member_name === 'string'
    ) {
      this.options.onMemberJoined?.({ id: info.member_id, name: info.member_name });
    }
    if (typeof info.message === 'string') {
      this.options.onInfo?.(info.message);
    }
  }

  /**
   * `ERROR` arm. S-sp-012: each {@link ErrorPayload} candidate is an
   * `unknown` raw read narrowed by its own guard — no cast before validation
   * (the `details` object read below sits AFTER its object gate, so it is a
   * post-validation boundary read, not laundering).
   */
  private handleError(msg: RawMessage): void {
    // S-sp-012: field view keyed by ErrorPayload (see `fields`).
    const err = SyncPlayClient.fields<ErrorPayload>(msg);
    // M-SYNCPLAY-19: `??` let a non-string `error_code` (a number, an object)
    // through `onError(_code: string, …)` — consumers string-interpolating the
    // code rendered `[object Object]`. Each candidate must BE a string or it
    // falls through, exactly as an absent one did.
    const code =
      typeof err.error_code === 'string'
        ? err.error_code
        : typeof err.code === 'string'
          ? err.code
          : 'UNKNOWN';
    const message = typeof err.message === 'string' ? err.message : 'Unknown error';
    // CONSOLIDATED m9 (review casualgamer Minor 7): SPEC §4's error frame may
    // carry a structured `details` object ("by how much / what limit"). It
    // used to die at this boundary. Object-guarded VERBATIM pass-through —
    // arrays and other JSON garbage read as absent, exactly like the rest of
    // the boundary's drop-the-garbage law.
    const details =
      typeof err.details === 'object' &&
      err.details !== null &&
      !Array.isArray(err.details)
        ? (err.details as Record<string, unknown>)
        : undefined;
    this.options.onError?.(code, message, details);
  }

  /**
   * `TYPING` arm. S-sp-012: `member_id` and `is_typing` are `unknown` raw
   * reads gated below exactly as before — the {@link TypingPayload} tie lives
   * in both routing maps (this client is also its outbound producer).
   */
  private handleTyping(msg: RawMessage): void {
    // S-sp-012: field view keyed by TypingPayload (see `fields`) — the same
    // interface the outbound `sendTyping` stamps, read from the other side.
    const typing = SyncPlayClient.fields<TypingPayload>(msg);
    if (typeof typing.member_id !== 'string') {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // CONSOLIDATED m1 (review asphp MINOR-2, secnet m1): `?? false` admitted
    // `'1'` / `1` / `{}` into a typed boolean consumer. Finite-truthiness is
    // not the law here — the producers stamp a real boolean (server reads
    // `=== true` or legacy '1', but only ever WRITES true/false).
    // phlix-syncplay-049 (S-sp-026) closes the SECOND half of that gap: m1
    // fixed what the flag READS as, but this arm still swallowed a malformed
    // flag as a `false` event, so one file held two laws for one coercion —
    // playback_sync now refuses the frame. Both arms read
    // {@link flagOrReject}: an absent `is_typing` keeps the `false` default
    // (a frame that never claimed typing), a present non-boolean is malformed
    // and is refused whole, never delivered as a fabricated typing-off.
    const isTyping = SyncPlayClient.flagOrReject(typing.is_typing, false);
    if (isTyping === undefined) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    this.options.onMemberTyping?.(typing.member_id, isTyping);
  }

  /**
   * Surface a `syncplay_chat` broadcast (M-SYNCPLAY-11; wire bytes on
   * {@link ChatBroadcastPayload}). Refuse-garbage precedent
   * ({@link handleTyping} / handleTimeSync / handleGroupList): the speaker id
   * and the text are the message — a frame missing either has no producer on
   * either carrier and must not be rendered (the m1-class lesson: defaulted
   * garbage becomes visible UX). `member_name` is an adjacent field both live
   * producers always stamp, so its absence (hand-built frames only) coerces
   * to `''` per the {@link normalizeMembers} idiom — never an invented
   * 'Unknown' (that fallback is the SERVER's record-level law, not the
   * library's). No self-echo suppression: see the onChat docblock for the
   * fan-out law and the identity rationale.
   */
  /**
   * `CHAT` broadcast arm. S-sp-012: the three {@link ChatBroadcastPayload}
   * fields are `unknown` raw reads narrowed by the guards that already owned
   * them — no cast before validation.
   */
  private handleChat(msg: RawMessage): void {
    // S-sp-012: field view keyed by ChatBroadcastPayload (see `fields`) — the
    // INBOUND spelling; the envelope `timestamp` below is read off `msg`
    // because it belongs to the envelope, not to this payload.
    const chat = SyncPlayClient.fields<ChatBroadcastPayload>(msg);
    if (typeof chat.member_id !== 'string' || typeof chat.message !== 'string') {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    const memberName = typeof chat.member_name === 'string' ? chat.member_name : '';
    // Envelope field — read off msg (BaseMessage.timestamp), not the payload.
    // phlix-syncplay-049: routes through the SAME sane-stamp decision
    // the time arms use (finite AND ≥1000 AND LW-050 window, unit-normalized)
    // — an untrustworthy stamp delivers `undefined`, the honest shape an
    // absent one already had (M-SYNCPLAY-19; the library never fabricates a
    // send time and never renders epoch-zero/uptime garbage as a timestamp).
    const timestampMs = SyncPlayClient.saneServerStamp(msg.timestamp);
    this.options.onChat?.(chat.member_id, memberName, chat.message, timestampMs);
  }

  /**
   * Surface a `syncplay_playback_queue` broadcast (M-SYNCPLAY-11; wire bytes
   * on {@link QueueBroadcastPayload}) and fold it into the cached group —
   * this frame, not a `group_state` re-broadcast, is the ONLY live
   * queue-change signal the producers emit (server :1271-1278, hub
   * :1763-1765). Normalization REUSES {@link normalizeQueue} verbatim: the
   * broadcast items and `group_state.group.queue` items share both producers'
   * per-carrier shape, and a frame whose `queue` is absent or not an array
   * is garbage the handleGroupList precedent drops — half-applied (or
   * fabricated-empty) queue state is exactly how next-up UIs start lying.
   * LW-044 (SPEC §4 Grouped-delivery law): the broadcast is room-scoped
   * fan-out — received while ungrouped it is refused like the command
   * family, and the fold below needs no null branch anymore.
   */
  /**
   * `PLAYBACK_QUEUE` broadcast arm. S-sp-012: the {@link
   * QueueBroadcastPayload} queue arrives as `unknown` and the array gate IS
   * its validation — the pre-cure `as Partial<...>` cast named the payload
   * before either check ran.
   */
  private handlePlaybackQueueBroadcast(msg: RawMessage): void {
    const group = this.group;
    if (group === null) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // S-sp-012: the raw value stands in for the payload — normalizeQueue
    // answers `undefined` for anything that is not an array (the ratified
    // drop arm).
    const rawQueue = SyncPlayClient.fields<QueueBroadcastPayload>(msg).queue;
    // S-sp-017 (finding syncplay-042): the broadcast maps every row through
    // normalizeQueue exactly like the group_state queue arm, so it rides the
    // same named ceiling — refuse whole, disclose, never trim silently.
    if (Array.isArray(rawQueue) && rawQueue.length > MAX_QUEUE_ITEMS_PER_FRAME) {
      SyncPlayClient.logCapFired('queue', MAX_QUEUE_ITEMS_PER_FRAME, rawQueue.length);
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    const queue = SyncPlayClient.normalizeQueue(rawQueue);
    if (queue === undefined) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // phlix-syncplay-008: fresh frozen store; the SAME array reference below
    // goes to onQueueChanged, and it is frozen too (items rebuilt fresh by
    // normalizeQueue, then sealed).
    this.group = SyncPlayClient.freezeGroup({ ...group, queue });
    this.options.onQueueChanged?.(queue);
  }

  /**
   * `HOST_TRANSFER` arm. S-sp-012: both {@link HostTransferPayload} ids are
   * `unknown` raw reads the guard below narrows to strings — no
   * pre-validation cast.
   */
  private handleHostTransfer(msg: RawMessage): void {
    // LW-044 (SPEC §4 Grouped-delivery law, unified posture — finding
    // phlix-syncplay-043): a transfer names two members of the room the
    // broadcast fans out to, and the fold below is a roster rewrite — a client
    // with no group receiving one is post-leave in-flight delivery, so it is
    // refused whole through onFrameDropped exactly like the command family and
    // the queue broadcast. Pre-fix the guard was conditional: the store fold
    // was skipped but onHostTransfer still fired, announcing a host change for
    // a room this client is not in. Both carriers emit this frame in-room only
    // (verified: :8097 handler + hub relay), so no honest producer is refused.
    if (this.group === null) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // S-sp-012: field view keyed by HostTransferPayload (see `fields`).
    const transfer = SyncPlayClient.fields<HostTransferPayload>(msg);
    if (typeof transfer.current_host_id !== 'string' || typeof transfer.new_host_id !== 'string') {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    this.group = SyncPlayClient.foldHostId(this.group, transfer.new_host_id);
    this.options.onHostTransfer?.(transfer.current_host_id, transfer.new_host_id);
  }

  /**
   * `PLAYBACK_SYNC` arm. S-sp-012: the {@link PlaybackSyncPayload} fields are
   * read as `unknown` off the raw record through their own guards (this arm
   * never carried a payload cast — it is named here so the interface is tied
   * to the reader that consumes it, not only to the sender that stamps it).
   */
  private handlePlaybackSync(msg: RawMessage): void {
    // S-sp-012: field view keyed by PlaybackSyncPayload (see `fields`) — the
    // same interface `reportPosition` stamps, read from the other side of the
    // wire. The envelope `timestamp` is not part of it and stays on `msg`.
    const sync = SyncPlayClient.fields<PlaybackSyncPayload>(msg);
    // LW-044: grouped-delivery law — see handlePlayback for the rationale.
    if (this.group === null) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // LW-041b (review syncplay__secnet #2): the old `?? ''` fold minted an
    // ANONYMOUS speaker — consumers key drift UI and member attribution on
    // this id, and '' matches no honest producer (both servers stamp the
    // authenticated sender). Refuse the frame, same law as handleChat /
    // handleTyping face the identical non-string member_id.
    if (typeof sync.member_id !== 'string') {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    const senderId = sync.member_id;
    // Frame-type decision (S294): playback_sync is a server-echoed STATE
    // REPORT, not a command. The server broadcasts it to EVERY group member —
    // stamped with the HOST id (SyncPlayManager::handlePlaybackSync excludes
    // nobody, unlike play/pause/seek which exclude the sender) — so the host's
    // own authoritative frame comes back to it, and in a one-member room that
    // frame is the ONLY re-anchor source. Consuming our own playback_sync is
    // therefore required. COMMAND frames keep the self-echo drop (see
    // handlePlayback/handleSeek — acting on our own commands would loop).
    // M-SYNCPLAY-12: even a STATE REPORT needs a finite numeric position to be
    // worth re-anchoring on — with a malformed one there is nothing to
    // re-anchor to, and defaulting 0 would soft-seek every consumer away from
    // where the reporter actually is. Drop the frame; the absent-flag and
    // server_time fallbacks below stay (an ABSENT claim is not a malformed
    // one — a present-but-non-boolean `is_playing` is gated on its own line
    // below, since its default carries meaning).
    const position = this.positionOrDrop(sync.position, sync.current_media_id);
    if (position === null) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // phlix-syncplay-049 cure (S-sp-026): `typeof x === 'boolean' ? x : false`
    // was NOT a truthful default here. On this type `false` is a destructive
    // claim — it tells every consumer the room PAUSED — so a carrier that
    // forged, truncated or mis-typed the flag (`'yes'`, `1`, `null`) paused
    // the room through `onPlaybackSync`, while the honest producers
    // (`SyncPlayManager.php:1506`/`:1574` group state, hub
    // `SyncPlayRelayWorker.php` echo) only ever stamp a real boolean. The
    // absent-flag default survives (an absent key makes no claim); a PRESENT
    // non-boolean now refuses the frame whole through the same lane the
    // position gate above uses, per {@link flagOrReject}.
    //
    // CONTRACT (seat NOTE): malformed-flag frames are refused instead of
    // default-pausing. Both live servers emit strict booleans on the verified
    // paths, so healthy consumers are unaffected — patch/minor bump + re-pin.
    const isPlaying = SyncPlayClient.flagOrReject(sync.is_playing, false);
    if (isPlaying === undefined) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // Carrier unit normalization (M-SYNCPLAY-04): the `:8097` echo arrives in
    // UNIX seconds, the hub echo in ms — consumers get ms either way.
    // M-SYNCPLAY-19: non-finite stamps take the same honest fallback.
    const serverTime = SyncPlayClient.serverTimeOrNow(
      sync.server_time,
      () => this.getSynchronizedTime(),
    );
    // S446 soft-correction carry (M-SYNCPLAY-08): the `:8097` server unicasts
    // a `nudge` object on the directed out-of-sync frame
    // (`SyncPlayManager.php:1569-1585` @84e55800) riding this SAME type. Before this it
    // was dropped on the floor here, so embedders could not implement the
    // owner-ruled "nudge, never seek" correction at all. Delivered as the
    // 5th (additive, BREAKING-free) argument; `undefined` whenever the frame
    // carried none — the group echo and every hub-relay frame.
    //
    // syncplay-005 (S-sp-007): DIRECTED-FRAME IDENTITY TEST. A nudge is rate
    // policy addressed to exactly one member, and the frame names that member
    // — the emitter stamps the directed frame with the RECIPIENT's own id
    // (`SyncPlayManager.php:1570` @84e55800, "the recipient is the one
    // nudged"), which is why {@link PlaybackSyncPayload} spells the identifier
    // as "`member_id === your id` + `nudge` present" and SPEC §4.2 scopes the
    // object to "directed frames ONLY". The handler already refused a
    // non-string `member_id` (LW-041b above) — the field's TYPE was gated and
    // its BEARER was not, so a carrier that mis-fans one directed frame to the
    // room handed EVERY member a foreign member's correction to act on. The
    // gate drops the policy and keeps the report: this type is a server-echoed
    // STATE report the whole room consumes (S294 re-anchor law, sender
    // included), so the four state args still flow, and the frame is not
    // malformed — `onFrameDropped` stays out of it. An un-addressed nudge
    // degrades to exactly the shape an echo already has: `undefined`, never a
    // narrowed shell (drop WHOLE, not per-field — nothing invented). Keyed on
    // the CURRENT id, so a SPEC §9.2 `adoptServerIdentity` follows it like
    // every other identity decision here (isHost, the echo suppressions).
    const nudge =
      senderId === this.memberId ? SyncPlayClient.normalizeNudge(sync.nudge) : undefined;
    this.options.onPlaybackSync?.(senderId, position, isPlaying, serverTime, nudge);
    // phlix-syncplay-017: the dedicated un-missable policy hook. Fires ONLY
    // when the frame carried a nudge (narrowed to an object); echo/hub
    // frames stay single-callback, refused frames never reach this line
    // (every guard above returned via onFrameDropped first). Same normalized
    // object as the 5th arg above — normalized once, delivered by reference.
    if (nudge !== undefined) {
      this.options.onNudge?.(senderId, nudge);
    }
  }

  /**
   * `TIME_SYNC` advisory arm. S-sp-012: the seven {@link TimeSyncPayload}
   * fields are `unknown` raw reads the shape gate narrows in place — the
   * pre-cure `as Partial<...>` cast named the payload before any check ran.
   */
  private handleTimeSync(msg: RawMessage): void {
    // S-sp-012: field view keyed by TimeSyncPayload (see `fields`).
    const advisory = SyncPlayClient.fields<TimeSyncPayload>(msg);
    // Server wire truth: SyncPlayManager.php:1650-1658 @bc3b9b33 — seven fields, mixed
    // units, NO `client_time`. Parse-at-the-boundary: an advisory snapshot is
    // only meaningful whole, so a frame failing the real shape is DROPPED
    // (handleGroupList precedent). The pre-fix code read the fabricated
    // `client_time` off the frame and defaulted it to 0, handing consumers a
    // timestamp that never existed on any socket.
    // M-SYNCPLAY-19: the four numeric fields must be FINITE numbers — a
    // `1e999` stamp would otherwise reach consumers typed as real ms.
    if (
      typeof advisory.member_id !== 'string' ||
      typeof advisory.group_id !== 'string' ||
      !(typeof advisory.server_time === 'number' && Number.isFinite(advisory.server_time)) ||
      !(typeof advisory.offset_ms === 'number' && Number.isFinite(advisory.offset_ms)) ||
      !(typeof advisory.latency_ms === 'number' && Number.isFinite(advisory.latency_ms)) ||
      !(typeof advisory.drift_rate === 'number' && Number.isFinite(advisory.drift_rate)) ||
      typeof advisory.is_stable !== 'boolean'
    ) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // phlix-syncplay-046 (S-sp-033): the shape gate above proves FINITE; this
    // one proves DOMAIN — the same clamp-then-forward law the nudge numerics
    // carry (CONSOLIDATED m2: "`FINITE` is not `DOMAIN`"). Each bound is the
    // advisory's OWN producer's limit, not this library's local law:
    // `latency_ms` is a mean of `rtt / 2` over samples admitted under
    // `MAX_ACCEPTABLE_RTT` (1000 on both producers — `time-sync.ts:80` and the
    // server's `TimeSync.php:67`), `drift_rate` rides the COARSE guard
    // `ADVISORY_DRIFT_RATE_MIN/MAX` because the server's window slope is
    // UNCLAMPED (`TimeSync.php:317`, SPEC §7 "Server clamp asymmetry") and the
    // estimator has been fed on the live ping path since server `d08ceb3e`, and
    // `offset_ms` sits inside a chosen guard band documented on
    // `TIME_SYNC_OFFSET_CEILING_MS`. Out-of-band values (the report's `1e18`)
    // have no honest producer. The advisory snapshot is
    // "only meaningful whole" (the law this handler already states above), so
    // an out-of-domain magnitude refuses the FRAME through the existing
    // `'malformed'` drop arm rather than forwarding a partial row the
    // `TimeSyncState` model types as real ms.
    if (
      Math.abs(advisory.offset_ms) > TIME_SYNC_OFFSET_CEILING_MS ||
      advisory.latency_ms < 0 ||
      advisory.latency_ms > MAX_ACCEPTABLE_RTT ||
      advisory.drift_rate < ADVISORY_DRIFT_RATE_MIN ||
      advisory.drift_rate > ADVISORY_DRIFT_RATE_MAX
    ) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    this.options.onTimeSync?.({
      memberId: advisory.member_id,
      groupId: advisory.group_id,
      serverTimeSec: advisory.server_time,
      offsetMs: advisory.offset_ms,
      latencyMs: advisory.latency_ms,
      driftRate: advisory.drift_rate,
      isStable: advisory.is_stable,
    });
  }

  /**
   * `GROUP_LIST` reply arm. S-sp-012: `groups` is an `unknown` raw read and
   * the `Array.isArray` gate below IS its validation — the pre-cure `as
   * Partial<{@link GroupListResponsePayload}>` cast named the payload before
   * the gate ran.
   */
  private handleGroupList(msg: RawMessage): void {
    // The reply envelope is `{groups, count}` on BOTH carriers; only `groups`
    // is surfaced to consumers (`count === groups.length` there, so it is
    // derivable — see SPEC §4 group_list reply block).
    // S-sp-012: field view keyed by GroupListResponsePayload (see `fields`);
    // the Array.isArray gate below is its validation.
    const reply = SyncPlayClient.fields<GroupListResponsePayload>(msg);
    const groups = reply.groups;
    if (!Array.isArray(groups)) {
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // S-sp-017 (finding syncplay-042): the row-count ceiling rides the same
    // refuse-whole-frame law as the group_state arms — server `MAX_GROUPS`
    // (100) is policy, not a wire guarantee, and the filter/map below would
    // otherwise normalize a hostile carrier's million-row list unbounded.
    if (groups.length > MAX_GROUP_LIST_ROWS) {
      SyncPlayClient.logCapFired('group_list', MAX_GROUP_LIST_ROWS, groups.length);
      this.options.onFrameDropped?.('malformed', msg);
      return;
    }
    // CONSOLIDATED M10: the filter below IS the element-level guard, sharing
    // normalizeMembers' law — `groups: [null]` used to throw mid-fold. It
    // drops non-object rows without re-ordering; map() still normalizes each
    // surviving row's FIELDS.
    // Parse-at-the-boundary against the REAL producer keys (server
    // groupSummary() :1740-1750, hub handleCanonicalGroupList() :1938-1943 —
    // every key always emitted, so each row is total-typed, never optional).
    // S-syncplay-27 (finding phlix-syncplay-032): the element guard now also
    // DROPS non-string-`id` rows instead of minting `''`. `id` is identity —
    // a coerced-empty row is a joinable nameless room one `joinGroup('')`
    // away, the LW-041a hazard relocated one layer up from the group_state
    // gate. Both producers emit `id` as a string (server groupSummary()
    // takes a typed `string $id`; hub handleCanonicalGroupList()
    // substr-derives theirs — re-checked against committed blobs
    // 262f01d3 / b7ad2a3e), so a non-string id has NO honest producer: it is
    // type-garbage and goes. A producer-SUPPLIED empty string is still a
    // string and survives verbatim — the law is type-scoped, LW-041a parity.
    // Element-level drops stay silent like the non-object skip; a
    // well-formed `{groups: []}`-shaped frame still surfaces (possibly empty).
    const rows = groups.filter(
      (g) => typeof g === 'object' && g !== null && typeof g.id === 'string',
    );
    const list: GroupListSummaryRow[] = rows.map(
      (g): GroupListSummaryRow => ({
        id: g.id, // string by the element-drop law above (S-syncplay-27)
        name: typeof g.name === 'string' ? g.name : '',
        member_count: SyncPlayClient.finiteOr(g.member_count, 0), // M-SYNCPLAY-19
        has_password: typeof g.has_password === 'boolean' ? g.has_password : false,
        current_media: typeof g.current_media === 'string' ? g.current_media : null,
        is_playing: typeof g.is_playing === 'boolean' ? g.is_playing : false,
      }),
    );
    this.options.onGroupList?.(list);
  }

  // --- Internals -----------------------------------------------------------

  /**
   * S-sp-012 (finding syncplay-010): the inbound field view for ONE arm.
   * `P` is that arm's exported payload interface, so the view exposes exactly
   * the fields the wire type declares and NOTHING ELSE — reaching for a field
   * the interface does not name is a compile error. Every value it hands back
   * is still `unknown`: the arm's own guard owns the narrowing
   * (parse-don't-validate, SPEC §2). That is the opposite of the pre-cure
   * `msg as Partial<X>`, which asserted the whole frame's VALUES were already
   * typed before any check had run. Runtime-identity (the raw record is
   * returned untouched), so the wire and the event stream are unchanged.
   */
  private static fields<P extends object>(msg: RawMessage): { readonly [K in keyof P]: unknown } {
    // The cast here is provably type-preserving: the target's every value type
    // is `unknown`, which is exactly what the raw record already holds, and the
    // SAME object is returned. What the mapped type changes is the KEY SET —
    // the arm may name only fields its payload interface declares, and a field
    // the interface does not carry is a compile error. That is the opposite of
    // the pre-cure `msg as Partial<X>`, which asserted the VALUES were already
    // typed before any guard had run.
    return msg as { readonly [K in keyof P]: unknown };
  }

  /**
   * S-sp-012 (finding syncplay-010): the payload parameter is tied to the
   * exported interface for `type` at compile time via
   * {@link SyncPlayOutboundPayloadByType} — a sender that ships a field its
   * payload type does not carry, or omits a required one, is a typecheck
   * error, not a runtime surprise. The runtime payload stays the flat
   * `Record<string, unknown>` `encodeMessage` spreads into the envelope: the
   * map is a compile-time tie only, and the wire bytes are unchanged.
   */
  private dispatch<T extends keyof SyncPlayOutboundPayloadByType>(
    type: T,
    payload: SyncPlayOutboundPayloadByType[T],
  ): void {
    this.send(encodeMessage(type, { ...payload }, this.now));
  }
}
