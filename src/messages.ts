/**
 * messages.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

/**
 * SyncPlay message types and per-message payload interfaces.
 *
 * This is the SHARED, CANONICAL mirror of the PHP server's
 * `src/Session/SyncPlay/Messages.php`. Every message type string and every
 * wire field name (snake_case) must match the server byte-for-byte — and the
 * match is mechanically pinned: `test/dialectSsot.test.ts` set-compares this
 * catalog against the SPEC §3 table and, whenever the sibling checkouts are
 * visible, against the server's `TYPE_*` constants and the hub relay's wire
 * literals (strict mode `PHLIX_DIALECT_GUARD_STRICT=1`).
 *
 * Canonical decisions (see SPEC.md for the full rationale):
 * - Every message `type` is prefixed `syncplay_` with an UNDERSCORE separator.
 *   (Roku's `syncplay.` dot prefix is WRONG and must not be used.)
 * - Producers stamp `protocol_version` `1` on every message they send. The
 *   wire decoder tolerates its absence (legacy Tizen wrappers and older
 *   servers omit the key — LW-049/SPY-S15), which is why the receiving
 *   envelope `WireEnvelope` types the field optional while the canonical
 *   `BaseMessage` keeps it required (phlix-syncplay-007 / S-syncplay-07).
 * - Wire field names are snake_case (e.g. `group_id`, `member_id`,
 *   `current_media_id`, `playback_position`, `server_time`, `client_time`).
 */

/**
 * All 19 SyncPlay message type constants, mirroring
 * `Phlix\Session\SyncPlay\Messages::TYPE_*` exactly.
 */
export const SYNCPLAY_MESSAGE_TYPES = {
  // --- Group management ---
  GROUP_CREATE: 'syncplay_group_create',
  GROUP_JOIN: 'syncplay_group_join',
  GROUP_LEAVE: 'syncplay_group_leave',
  GROUP_STATE: 'syncplay_group_state',
  GROUP_LIST: 'syncplay_group_list',

  // --- Playback control ---
  PLAYBACK_PLAY: 'syncplay_playback_play',
  PLAYBACK_PAUSE: 'syncplay_playback_pause',
  PLAYBACK_SEEK: 'syncplay_playback_seek',
  PLAYBACK_QUEUE: 'syncplay_playback_queue',
  PLAYBACK_SYNC: 'syncplay_playback_sync',

  // --- Chat ---
  CHAT: 'syncplay_chat',
  TYPING: 'syncplay_typing',

  // --- Host management ---
  HOST_TRANSFER: 'syncplay_host_transfer',
  HOST_ELECT: 'syncplay_host_elect',

  // --- Time synchronization ---
  TIME_PING: 'syncplay_time_ping',
  TIME_PONG: 'syncplay_time_pong',
  TIME_SYNC: 'syncplay_time_sync',

  // --- Informational ---
  ERROR: 'syncplay_error',
  INFO: 'syncplay_info',
} as const;

/** Union of every valid SyncPlay message type string. */
export type SyncPlayMessageType =
  (typeof SYNCPLAY_MESSAGE_TYPES)[keyof typeof SYNCPLAY_MESSAGE_TYPES];

/**
 * The current SyncPlay protocol version. Mirrors
 * `Messages::PROTOCOL_VERSION` and `TimeSync::PROTOCOL_VERSION` (both `1`).
 */
export const PROTOCOL_VERSION = 1;

/**
 * Ordered list of all valid message type strings (mirrors
 * `Messages::VALID_TYPES`). Useful for validation and exhaustiveness tests. Frozen at runtime
 * (`Object.freeze`) as well as typed `readonly`, so a mutating consumer throws
 * in strict mode instead of silently corrupting the catalogue.
 */
export const ALL_MESSAGE_TYPES: readonly SyncPlayMessageType[] = Object.freeze([
  SYNCPLAY_MESSAGE_TYPES.GROUP_CREATE,
  SYNCPLAY_MESSAGE_TYPES.GROUP_JOIN,
  SYNCPLAY_MESSAGE_TYPES.GROUP_LEAVE,
  SYNCPLAY_MESSAGE_TYPES.GROUP_STATE,
  SYNCPLAY_MESSAGE_TYPES.GROUP_LIST,
  SYNCPLAY_MESSAGE_TYPES.PLAYBACK_PLAY,
  SYNCPLAY_MESSAGE_TYPES.PLAYBACK_PAUSE,
  SYNCPLAY_MESSAGE_TYPES.PLAYBACK_SEEK,
  SYNCPLAY_MESSAGE_TYPES.PLAYBACK_QUEUE,
  SYNCPLAY_MESSAGE_TYPES.PLAYBACK_SYNC,
  SYNCPLAY_MESSAGE_TYPES.CHAT,
  SYNCPLAY_MESSAGE_TYPES.TYPING,
  SYNCPLAY_MESSAGE_TYPES.HOST_TRANSFER,
  SYNCPLAY_MESSAGE_TYPES.HOST_ELECT,
  SYNCPLAY_MESSAGE_TYPES.TIME_PING,
  SYNCPLAY_MESSAGE_TYPES.TIME_PONG,
  SYNCPLAY_MESSAGE_TYPES.TIME_SYNC,
  SYNCPLAY_MESSAGE_TYPES.ERROR,
  SYNCPLAY_MESSAGE_TYPES.INFO,
]);

/** True if `type` is one of the 19 valid SyncPlay message types. */
export function isValidMessageType(type: string): type is SyncPlayMessageType {
  return (ALL_MESSAGE_TYPES as readonly string[]).includes(type);
}

/**
 * Playback state values used in `playback_state`, mirroring GroupState
 * `STATE_PLAYING` / `STATE_PAUSED` / `STATE_BUFFERING` / `STATE_STOPPED`.
 * `stopped` is also the client default before any state is known.
 */
export type PlaybackState = 'playing' | 'paused' | 'buffering' | 'stopped';

// ---------------------------------------------------------------------------
// Domain models
// ---------------------------------------------------------------------------

/**
 * A SyncPlay group member, as carried on the wire inside `group.members`.
 * Field names are snake_case to match the server (`getState()` member shape).
 */
export interface SyncPlayMember {
  id: string;
  name: string;
  is_host: boolean;
  /**
   * When the member joined, in UNIX **SECONDS** (server `time()` stamps —
   * phlix-server `SyncPlayManager` member rows; SPEC §4 field-family (ii)).
   * NOT ms: multiply by 1000 before comparing with any position/pong clock.
   * LW-048 (review syncplay__crossfe): unit named at the type because the
   * wire carries no suffix to tell you.
   */
  joined_at: number;
}

/**
 * The `members` field AS THE WIRE CARRIES IT inside a `group_state` payload.
 *
 * The LIVE spelling (and the only spelling phlix-server has EVER emitted —
 * `GroupState::getState()` builds `$membersDict[$memberId]` since the initial
 * SyncPlay commit) is a DICTIONARY keyed by member id. The array spelling is
 * accepted too: it is this library's own normalized model shape ({@link
 * SyncPlayGroup.members}), which hand-built frames (tests, consumers
 * re-feeding a stored group) may carry.
 */
export type SyncPlayMembersWire =
  | SyncPlayMember[]
  | Record<string, Partial<SyncPlayMember> & { id?: string }>;

/**
 * The SyncPlay group MODEL the library exposes to consumers (via `onState` /
 * `getGroup`). Field names mirror `GroupState::getState()` EXACTLY: the group
 * identity uses `group_id` / `group_name` (NOT `id` / `name` — those spellings
 * belong to the members and to the `listGroups()` rows). getState() always
 * emits: group_id, group_name, member_count, members, host_id,
 * current_media_id, current_media_duration, playback_position, playback_state,
 * queue, created_at, last_activity_at.
 *
 * S416: on the WIRE, `members` arrives as a DICTIONARY keyed by member id
 * ({@link SyncPlayGroupWire}); this model is the library's NORMALIZED view —
 * `handleGroupState` folds the dict (or a tolerated array) into this array.
 * `queue` is carried verbatim per the producers, with per-carrier item
 * fields — see {@link PlaybackQueueItem} (M-SYNCPLAY-06: before that fix
 * `handleGroupState` silently dropped it).
 */
export interface SyncPlayGroup {
  group_id: string;
  group_name: string;
  /** NORMALIZED member list (the wire dict folded to an array, S416). */
  members: SyncPlayMember[];
  member_count?: number;
  host_id: string | null;
  current_media_id: string | null;
  /** Duration of the current media in ms (useful for clamping positions). */
  current_media_duration?: number | null;
  playback_position: number;
  playback_state: PlaybackState;
  /**
   * The playback queue, as the producer sent it (the SPEC §4 block is
   * "verbatim getState()"). Both live carriers always emit the key (possibly
   * `[]`); item fields are per-carrier ({@link PlaybackQueueItem}). The
   * library normalizes defensively and NEVER fabricates a queue a frame did
   * not carry — `undefined` means the frame omitted the key (hand-built
   * frames only).
   */
  queue?: PlaybackQueueItem[];
  /**
   * Group birth / last-activity time, in UNIX **SECONDS** (server `time()`
   * stamps — SPEC §4 field-family (ii); the ms law covers POSITIONS only).
   * Multiply by 1000 before use with ms clocks. LW-048 names the unit at the
   * type; both producers stamp seconds (`GroupState.php` era `time()`).
   */
  created_at?: number;
  last_activity_at?: number;
  /**
   * NOT emitted by `GroupState::getState()` (and therefore never present on a
   * group_state message). Only the `listGroups()` summary carries it. Kept
   * optional here so a listGroups consumer can reuse this type without breakage.
   */
  has_password?: boolean;
}

// ---------------------------------------------------------------------------
// Common message envelope
// ---------------------------------------------------------------------------

/**
 * The envelope a RECEIVER may legitimately see on the wire.
 *
 * `protocol_version` is optional HERE because the legacy-unwrap path in
 * framing.ts (deprecated Tizen `syncplay_*` wrapper) and older server builds
 * hand through frames that carry no stamp at all — a decoder-mandated
 * absence, tolerated by the LW-049/SPY-S15 value law (phlix-syncplay-007).
 * `RawMessage` is built on this shape so decoded frames are typed honestly
 * instead of via a cast that pretends the stamp is always present.
 */
export interface WireEnvelope {
  type: SyncPlayMessageType;
  /** Absent on legacy-wrapped and pre-stamp frames; readers must arm for it. */
  protocol_version?: number;
  /** Sender wall-clock at send time, ms. Optional on the wire. */
  timestamp?: number;
}

/**
 * The canonical STAMPED envelope: every message this client ENCODES carries
 * `protocol_version` (`PROTOCOL_VERSION`), so producers keep the required
 * typing. This is `WireEnvelope` narrowed by the stamp guarantee; the
 * receiver-side decoded shape is the wider `WireEnvelope` (S-syncplay-07).
 */
export interface BaseMessage extends WireEnvelope {
  protocol_version: number;
}

// ---------------------------------------------------------------------------
// Client -> server payloads (the body merged into the envelope)
// ---------------------------------------------------------------------------

export interface GroupCreatePayload {
  group_name: string;
  member_id?: string;
  member_name?: string;
  /** SHA-256 hex of the password (optional). */
  password_hash?: string;
}

export interface GroupJoinPayload {
  group_id: string;
  member_id?: string;
  member_name?: string;
  password_hash?: string;
}

export interface GroupLeavePayload {
  group_id: string;
  member_id: string;
}

export type GroupListPayload = Record<string, never>;

export interface PlaybackPlayPayload {
  group_id: string;
  member_id: string;
  position: number;
  /** Omitted entirely while `SyncPlayClient.isSyncReady()` is false (SPEC §5 sync-readiness law); absence is legal on both carriers — §4.2 echo law, the server's `?? time()` arm owns a missing stamp. */
  server_time?: number;
}

export interface PlaybackPausePayload {
  group_id: string;
  member_id: string;
  position: number;
  /** Omitted entirely while `SyncPlayClient.isSyncReady()` is false (SPEC §5 sync-readiness law); absence is legal on both carriers — §4.2 echo law, the server's `?? time()` arm owns a missing stamp. */
  server_time?: number;
}

export interface PlaybackSeekPayload {
  group_id: string;
  member_id: string;
  from_position: number;
  to_position: number;
  /** Omitted entirely while `SyncPlayClient.isSyncReady()` is false (SPEC §5 sync-readiness law); absence is legal on both carriers — §4.2 echo law, the server's `?? time()` arm owns a missing stamp. */
  server_time?: number;
}

/**
 * One playback-queue entry, exactly as the live producers emit it.
 *
 * `:8097` `phlix-server`: `GroupState::getState()` nests `$this->playbackQueue`
 * under `group_state.group.queue` (`GroupState.php:1081` @c904aa4d, inside `getState()`
 * from :1059, @c904aa4d), and `SyncPlayManager.php:1295-1297` (@c904aa4d)
 * broadcasts the same array under `syncplay_playback_queue`; items are built
 * by `GroupState::addToQueue()` (`GroupState.php:921-926`, @c904aa4d):
 * `media_id` + `media_info` (title, thumbnail, …)
 * + `added_at` (UNIX seconds, `time()`) + `added_by` (the host member id at
 * enqueue time, nullable — `hostId` may be null).
 *
 * `:8804` `phlix-hub` relay: items are narrowed to `media_id` + `media_info`
 * ONLY (`SyncPlayRelayWorker.php:2319-2347`, @8913ae11; the narrowed array is
 * emitted at :1959 and :2367-2369) — on that carrier `added_at`/`added_by`
 * are ABSENT, never zeroed.
 */
export interface PlaybackQueueItem {
  media_id: string;
  media_info?: Record<string, unknown>;
  /** `:8097` server only (UNIX seconds); never emitted by the `:8804` hub relay. */
  added_at?: number;
  /** `:8097` server only (member id at enqueue time, nullable); never emitted by the `:8804` hub relay. */
  added_by?: string | null;
}

/**
 * The OUTBOUND `syncplay_playback_queue` request shape (host replaces the
 * queue; SPEC §4.1). The lib's `sendQueue` ships `group_id` + `queue` only —
 * the server derives the acting member from the authenticated connection
 * (S289) and stamps the actor server-side.
 */
export interface PlaybackQueuePayload {
  group_id: string;
  queue: PlaybackQueueItem[];
  /**
   * @deprecated v0.2 surface diet (S-sp-018, finding syncplay-052): vestigial
   * field — no producer in this library ever writes it (`sendQueue` ships
   * `group_id` + `queue`), and the `:8097` server ignores any claimed
   * `member_id` on this frame, stamping the authenticated actor instead
   * (S289). The KEY is also absent from both live BROADCAST shapes
   * ({@link QueueBroadcastPayload}). The property retires from the type in
   * the next major per the ratified deprecate-then-remove sequence
   * (RELEASE.md step 1); reading it stays legal until then and writing it
   * changes no byte the server consults.
   */
  member_id?: string;
}

/**
 * Which side of the authoritative playhead the drifting member sits on
 * (S446 nudge, SPEC §4). The server picks the literal pair
 * `$behind ? 'behind' : 'ahead'` at phlix-server
 * `src/Session/SyncPlay/SyncPlayManager.php:1578` (@84e55800), where
 * `$behind` is `drift_ms > 0` (:1566-1567) and `drift_ms` =
 * authoritative position − reporter's last reported position.
 */
export type PlaybackSyncNudgeDirection = 'behind' | 'ahead';

/**
 * The S446 soft-desync correction object riding a server-DIRECTED
 * `syncplay_playback_sync` frame ("a rate-limited NUDGE — never a seek",
 * phlix-server `GroupState.php:39` @84e55800 policy header). Emitted ONLY by
 * `SyncPlayManager::sendOutOfSyncNudge()`, unicast to the member whose
 * just-ingested position fell outside the group tolerance (guard
 * phlix-server `src/Session/SyncPlay/SyncPlayManager.php:1529-1531` @84e55800,
 * @84e55800); the group echo (:1517-1524) NEVER carries it, and the
 * `:8804` hub relay produces no nudge at all (phlix-hub
 * `src/SyncPlay/SyncPlayRelayWorker.php` has zero nudge producers;
 * SPEC §8.4 "not relayed"). Fields as the emitter stamps them
 * (`SyncPlayManager.php:1576-1584`, @84e55800):
 */
export interface PlaybackSyncNudge {
  /**
   * Group position − reported position, ms (computed :1566). Positive =
   * the member is BEHIND the room.
   */
  drift_ms?: number;
  /** Literal pair stamped at :1578 (`$behind ? 'behind' : 'ahead'`). */
  direction?: PlaybackSyncNudgeDirection;
  /**
   * Recommended playRate correction: `1 ± GroupState::NUDGE_RATE_STEP`
   * (step 0.1, phlix-server `GroupState.php:179` @c904aa4d), i.e. 1.1 when behind,
   * 0.9 when ahead (:1579-1581).
   */
  suggested_rate?: number;
  /**
   * The group's position tolerance the in-sync verdict was judged
   * against (:1582 → `GroupState::getPositionTolerance()`; default
   * `POSITION_TOLERANCE` = 2000 ms, `GroupState.php:136` @c904aa4d).
   */
  tolerance_ms?: number;
  /**
   * Minimum spacing before the SAME member can be nudged again —
   * `GroupState::NUDGE_COOLDOWN_MS` = 1000 ms (`GroupState.php:157` @c904aa4d,
   * @c904aa4d; slot claim `SyncPlayManager.php:1561`, consumed on the
   * wire at :1583).
   */
  cooldown_ms?: number;
}

export interface PlaybackSyncPayload {
  group_id: string;
  /** Echo frames carry the HOST id (:1518); nudge frames carry the DRIFTING
   * MEMBER's own id (:1570) — the recipient is the one nudged, so
   * `member_id === your id` + `nudge` present identifies the directed frame. */
  member_id: string;
  /** Stamped by BOTH live producers: echo phlix-server `SyncPlayManager.php:1520` @84e55800,
   * nudge :1572, hub relay phlix-hub `SyncPlayRelayWorker.php:1676` @f85f48ec; nullable.
   * Not delivered as its own `onPlaybackSync` argument — read it off the
   * cached group (`SyncPlayGroup.current_media_id`). */
  current_media_id?: string | null;
  position: number;
  is_playing: boolean;
  /**
   * WIRE UNITS MIX PER CARRIER (SPEC §8.4): UNIX **seconds** on `:8097`
   * (stamp site phlix-server `SyncPlayManager.php:1506` @84e55800 `time()`, echo
   * field :1523, nudge field :1575, @84e55800) vs **milliseconds**
   * on the hub relay (field phlix-hub `SyncPlayRelayWorker.php:1679` @f85f48ec
   * `nowMs()`, @f85f48ec). `SyncPlayClient.serverTimeToMs` normalizes
   * every delivered `server_time` to ms — the §4 ms law holds for consumers.
   * OUTBOUND frames omit the key entirely while `SyncPlayClient.isSyncReady()`
   * is false (SPEC §5 sync-readiness law); absence is legal on both carriers —
   * §4.2 echo law, the server's `?? time()` arm owns a missing stamp.
   */
  server_time?: number;
  /**
   * `:8097` server ONLY, and only on the directed out-of-sync frame
   * (`SyncPlayManager.php:1569-1585` @84e55800); ABSENT on the group echo and on
   * every hub-relay frame — absent, never zeroed (M-SYNCPLAY-08).
   */
  nudge?: PlaybackSyncNudge;
}

export interface ChatPayload {
  group_id: string;
  member_id: string;
  message: string;
}

export interface TypingPayload {
  group_id: string;
  member_id: string;
  is_typing: boolean;
}

/**
 * `syncplay_chat` AS THE LIVE CARRIERS BROADCAST IT — the inbound bytes
 * {@link SyncPlayClientOptions.onChat} consumes. The previous SPEC §4 block
 * listed only the OUTBOUND request shape ({@link ChatPayload}) for this type;
 * the fan-out rewrites it (M-SYNCPLAY-11, review `syncplay__gameux` M4 —
 * before that fix the library silently dropped these frames):
 *  - `:8097` phlix-server `SyncPlayManager::handleChatMessage` broadcast data
 *    :1323-1326 (@84e55800): `member_id` is the AUTHENTICATED id — the
 *    payload's self-asserted claim is never read (S289, `getUserId()` :1297) —
 *    `member_name` comes from the group member record with the server-side
 *    fallback `'Unknown'` (:1312), `message` is the trimmed-nonblank text
 *    (blank messages are dropped IN SILENCE, :1314-1316 — no error frame).
 *    NO `group_id` key rides the broadcast; membership is implicit in the
 *    fan-out.
 *  - `:8804` phlix-hub relay `handleCanonicalChat` broadcast :1795-1799
 *    (@5731fc79): the same three keys — `member_id` = the relay client id,
 *    `member_name` = the relay display name, same silent-blank law (:1791-1793).
 * Envelope `timestamp` is authoritative MILLISECONDS on both carriers
 * (phlix-server `Messages::getCurrentTimestamp()` = `microtime(true) * 1000`,
 * `Messages.php:924-927` @84e55800; hub `canonicalFrame` stamps `self::nowMs()`,
 * `SyncPlayRelayWorker.php:1230` @f85f48ec) — the former seconds-level payload
 * duplicate was dropped at S417.
 * Fan-out INCLUDES the sender on both carriers: the server call passes no
 * exclusion list and `broadcastToGroup` defaults `$excludeIds = []`
 * (`SyncPlayManager.php:1932` @84e55800), the hub calls `broadcastCanonical` without an
 * `$excludeClientId` (`SyncPlayRelayWorker.php:1795` @f85f48ec). Your own message comes
 * back to you as a chat frame — see {@link SyncPlayClientOptions.onChat}.
 * (The `handleChatMessage` @fires docblock's "excluding sender" is stale
 * server-side prose — the code carries no exclusion; the sibling
 * `handleChatTyping` DOES pass `[$memberId]` (:1380).)
 */
export interface ChatBroadcastPayload {
  /** Server-derived identity of the speaker (never the payload claim — S289). */
  member_id: string;
  member_name: string;
  message: string;
}

/**
 * `syncplay_playback_queue` AS THE LIVE CARRIERS BROADCAST IT — the inbound
 * bytes {@link SyncPlayClientOptions.onQueueChanged} consumes. The broadcast
 * payload carries EXACTLY ONE key beyond the envelope:
 *  - `:8097` phlix-server `SyncPlayManager::handlePlaybackQueue` broadcast
 *    :1271-1273 (@84e55800): `queue` = `GroupState::getPlaybackQueue()` —
 *    full four-field items per `addToQueue()` (`GroupState.php:921-926` @c904aa4d,
 *    @c904aa4d:
 *    `media_id`, `media_info`, `added_at` UNIX seconds, `added_by` nullable).
 *  - `:8804` phlix-hub relay `handleCanonicalPlaybackQueue` broadcast
 *    :1763-1765 (@5731fc79): `queue` with items narrowed to `media_id` +
 *    `media_info` by the same parser the relay's group_state uses
 *    (:1713-1747) — `added_at`/`added_by` ABSENT, never zeroed.
 * NO `group_id`/`member_id` rides either broadcast (unlike the OUTBOUND
 * factory shape {@link PlaybackQueuePayload} — the server derives both, S289).
 * Fan-out includes the sender on both carriers (no exclusion argument at
 * `:1271` / `:1763`). The server additionally publishes an internal snapshot
 * (`publishSnapshot()` :1278) but does NOT rebroadcast `group_state` — this
 * frame is the ONLY live queue-change signal a client receives.
 */
export interface QueueBroadcastPayload {
  /** Same per-carrier item law as `group_state.group.queue` — {@link PlaybackQueueItem}. */
  queue: PlaybackQueueItem[];
}

export interface HostTransferPayload {
  group_id: string;
  current_host_id: string;
  new_host_id: string;
}

export interface TimePingPayload {
  /** Client local wall-clock at ping time, ms. This is t1. */
  client_time: number;
}

// ---------------------------------------------------------------------------
// Server -> client payloads
// ---------------------------------------------------------------------------

/**
 * GROUP_STATE as the server actually emits it (SyncPlayManager::handleGroupCreate
 * / handleGroupJoin): the full group is nested under `group`, and the recipient's
 * own member id is in `your_id`. NOTE: the server does NOT flatten group fields
 * onto the envelope — Windows' flat reader is a divergence.
 */
/**
 * The `group` value AS THE SERVER PUTS IT under a `group_state` frame — the
 * same fields as {@link SyncPlayGroup} but with `members` in the WIRE spelling
 * ({@link SyncPlayMembersWire}: a dict keyed by member id live; array also
 * tolerated). {@link SyncPlayClient.handleGroupState} normalizes this to the
 * array-model {@link SyncPlayGroup}.
 *
 * Every field is optional because the decoder must not assume a partial frame
 * is a full group (it guards + fills defaults); the server's complete emission
 * is documented in SPEC.md §4.
 */
export interface SyncPlayGroupWire extends Partial<Omit<SyncPlayGroup, 'members'>> {
  members?: SyncPlayMembersWire;
}

export interface GroupStatePayload {
  group: SyncPlayGroupWire;
  your_id?: string;
}

/**
 * HOST_ELECT as the server emits it on host departure
 * (SyncPlayManager::leaveGroup → broadcastToGroup).
 */
export interface HostElectPayload {
  /**
   * SPEC §4 lists it optional because the LIVE broadcasts omit it: the `:8097`
   * host-leave broadcast carries only `elected_id`/`elected_by` (phlix-server
   * `SyncPlayManager.php:941-945` @814369eb) and the hub relay broadcast the
   * same two fields (phlix-hub `SyncPlayRelayWorker.php:2073-2076` @f26eecad);
   * only the legacy `Messages::hostElect()` factory stamps `group_id`
   * (phlix-server `Messages.php:640-649` @814369eb) and it has no production
   * caller. `handleHostElect` therefore does NOT read it; single-group
   * consumers treat absence as "the frame's group is the cached one".
   * (M-SYNCPLAY-08: before this field the interface disagreed with SPEC §4's
   * documented field roster.)
   */
  group_id?: string;
  elected_id: string | null;
  elected_by: string;
}

/**
 * TIME_PONG as the server emits it (TimeSync::processPing).
 * IMPORTANT: there is NO `server_receive_time` / t3 field. `server_time` IS the
 * server receive time (t2). The client must derive RTT from t1 and t4 alone.
 */
export interface TimePongPayload {
  /** Echoed client t1. */
  client_time: number;
  /** Server receive time t2 (ms). */
  server_time: number;
  protocol_version: number;
}

/**
 * TIME_SYNC as the server emits it — SERVER WIRE TRUTH,
 * `phlix-server/src/Session/SyncPlay/SyncPlayManager.php:1650-1658` @bc3b9b33
 * (`handleTimeSync`, reply sent with `Messages::frame` over the requesting
 * connection). The previous model here was FABRICATED: it promised a
 * `client_time` the server has never emitted (the handler silently defaulted
 * it to 0) and claimed `server_time` was ms. The live frame is an ADVISORY
 * sync-STATE snapshot answering a client `syncplay_time_sync` request — a
 * unicast reply, not a group broadcast. Units are mixed ON PURPOSE and must
 * be read per-field: `server_time` carries the `:8097` legacy seconds quirk
 * (`time()`), while `offset_ms` / `latency_ms` are milliseconds. The hub
 * relay (`:8804`) has no producer for this type and refuses inbound use
 * (SPEC §4; `hub.protocol_unsupported`).
 */
export interface TimeSyncPayload {
  /** Server-derived identity of the requester (S289 — payload member_id is ignored). */
  member_id: string;
  /** The requester's current group. */
  group_id: string;
  /** Server wall-clock in UNIX SECONDS (`time()` — the `:8097` seconds quirk), NOT ms. */
  server_time: number;
  /** Server's own clock-offset estimate in ms (`TimeSync::getTimeOffset()`). */
  offset_ms: number;
  /** Server's estimated one-way latency in ms (`TimeSync::getEstimatedLatency()`). */
  latency_ms: number;
  /** Server multiplicative drift factor, float ≈1.0 (`TimeSync::$localDriftRate`). */
  drift_rate: number;
  /** Whether the server deems its own sync stable (`TimeSync::isSyncStable()`). */
  is_stable: boolean;
  /** `Messages::frame` envelope stamp — always present on the wire. */
  protocol_version: number;
}

/**
 * Normalized TIME_SYNC model handed to `SyncPlayClientOptions.onTimeSync`.
 * Field units are named into the identifiers (`...Sec` vs `...Ms`) because the
 * wire itself mixes seconds and milliseconds. `serverTimeSec` is passed
 * VERBATIM — the `:8097` advisory's seconds stamp is preserved (phlix-server
 * `SyncPlayManager.php:1655` `time()`, @84e55800) — multiply by 1000 for ms.
 * This is NOT the `onPlaybackSync` law: since M-SYNCPLAY-04 that callback's
 * `serverTime` arrives NORMALIZED to ms at the decode boundary
 * (`SyncPlayClient.serverTimeToMs`, SPEC §4/§8.4) — never raw.
 */
export interface TimeSyncState {
  memberId: string;
  groupId: string;
  /** Server wall-clock, UNIX SECONDS (raw wire value). */
  serverTimeSec: number;
  /** Server clock-offset estimate, ms. */
  offsetMs: number;
  /** Server estimated one-way latency, ms. */
  latencyMs: number;
  /** Server drift factor (≈1.0). */
  driftRate: number;
  /** Whether the server deems its sync stable. */
  isStable: boolean;
}

/**
 * One `group_list` reply summary row — LIVE PRODUCER TRUTH, identical on both
 * carriers (all six keys are ALWAYS emitted):
 *  - `:8097`: `phlix-server/src/Session/SyncPlay/SyncPlayManager.php`
 *    `groupSummary()` :1740-1750 (`'id'`:1743 `'name'`:1744 `'member_count'`:1745
 *    `'has_password'`:1746 `'current_media'`:1747 `'is_playing'`:1748;
 *    `current_media` is `GroupState::getCurrentMediaId(): ?string`,
 *    GroupState.php:565 @84e55800);
 *  - `:8804`: `phlix-hub/src/SyncPlay/SyncPlayRelayWorker.php`
 *    `handleCanonicalGroupList()` row literal :1938-1943 (deliberately mirrors
 *    the Server summary; `has_password` is the truthful constant `false`).
 *
 * The identity keys are `id` / `name` — NOT `group_id` / `group_name` (that
 * spelling belongs only to the nested `group_state.group` block). The previous
 * model here was FABRICATED (`{group_id, group_name, has_password?}`): it
 * matched no byte on either socket, so consumers reading it against a live
 * reply silently saw `''`/`undefined` (SPEC §4 group_list reply block).
 */
export interface GroupListSummaryRow {
  /** Group id — producer key `id` (NOT `group_id`). */
  id: string;
  /** Display name — producer key `name` (NOT `group_name`). */
  name: string;
  /** Integer member count. */
  member_count: number;
  /** Whether the room is password-gated (always a real bool on the wire). */
  has_password: boolean;
  /** Current media id, or null when the room has no media loaded. */
  current_media: string | null;
  /** Whether the room is currently playing. */
  is_playing: boolean;
}

/**
 * GROUP_LIST reply as the server emits it — `syncplay_group_list`
 * (server → client). Producers: `phlix-server` `SyncPlayManager::handleGroupList`
 * reply send :1686-1689 and `phlix-hub` `SyncPlayRelayWorker::
 * handleCanonicalGroupList` send :1947-1950 — both frame
 * `{groups: <summary rows>, count: <int>}` beside the `Messages::frame`
 * envelope keys. `count === groups.length` on both.
 */
export interface GroupListResponsePayload {
  /** Array of group summary rows (see {@link GroupListSummaryRow}). */
  groups: GroupListSummaryRow[];
  /** Integer row count, emitted alongside `groups` by both producers. */
  count: number;
}

/**
 * The wire's typed error-name union, re-exported from `@phlix/contracts`
 * (LW-081, review `syncplay__crossfe` finding 12). The contracts source is
 * the single definition — `src/errors.ts` `SyncPlayErrorCode` = legacy
 * SCREAMING 12 ∪ dotted twins 8 = 20 names measured at `#v0.5.9` (restamped
 * from `#v0.5.8` by the dep-wave-1216 pin bump, following the S-syncplay-30
 * precedent; the set is identical at all three pins, L2 re-verified against
 * the installed v0.5.9 catalogue) — and
 * this line is a pure TYPE re-export: it is erased at build (both JS bundles
 * stay byte-identical; `test/errorCodeUnion.test.ts` L1/L2/L3 pin that
 * lineage, the catalogue equality and the shipped `dist/messages.d.ts`).
 * Because this line exists, the shipped d.ts graph references
 * `@phlix/contracts` and the manifest declares it a REQUIRED peer
 * (phlix-syncplay-035; see package.json `//peerDependencies`). The re-export
 * is downstream type ergonomics — it lets a consumer type-switch on
 * `error_code` while importing only this package — not a claim of adoption:
 * the observed estate consumers import the union from contracts directly
 * (phlix-syncplay-060). `error_code` itself deliberately keeps the free-
 * `string` wire typing below and in `SyncPlayClientOptions.onError`
 * (parse-don't-validate on an external wire; the client's `'UNKNOWN'`
 * fallback sentinel is intentionally NOT a union member).
 *
 * The runtime companion {@link isSyncPlayErrorCode} below DOES emit JS — it
 * reads a LOCAL mirror of the catalogue, never an import of contracts, so
 * the bundle's contracts-free posture holds (syncplay-030).
 */
import type { SyncPlayErrorCode } from '@phlix/contracts';

export type { SyncPlayErrorCode } from '@phlix/contracts';

/**
 * Ordered catalogue of every advertised SyncPlay error name — the runtime
 * mirror of the {@link SyncPlayErrorCode} union re-exported above (legacy
 * SCREAMING 12 in `Messages::error` order, then the dotted twins 8; same
 * order as the era pin in `test/errorCodeUnion.test.ts`).
 *
 * Single-source law (syncplay-030): this list is what
 * {@link isSyncPlayErrorCode} reads, and it cannot drift from the union in
 * either direction —
 *  - an INVENTED name is a typecheck error: the explicit
 *    `readonly SyncPlayErrorCode[]` annotation rejects any literal that is
 *    not a union member (the union being contracts', re-exported above);
 *  - a MISSING name reddens `test/errorCodeUnion.test.ts` L4, which pins
 *    this list element-for-element against the contracts runtime catalogue
 *    `SYNCPLAY_ERROR_CODES` — the very list the union is declared from.
 *
 * Deliberately NOT a re-export of `SYNCPLAY_ERROR_CODES` itself: the runtime
 * bundle never imports `@phlix/contracts` (the peer is type-only by the
 * phlix-syncplay-035 posture, pinned in package.json `//peerDependencies`
 * and `test/packageManifest.test.ts`), so the names are mirrored and pinned
 * here exactly as the era pin mirrors them in the test. Frozen
 * (`Object.freeze`) as well as typed `readonly`, per the ALL_MESSAGE_TYPES
 * posture above.
 */
export const ALL_SYNCPLAY_ERROR_CODES: readonly SyncPlayErrorCode[] = Object.freeze([
  'UNKNOWN_MESSAGE',
  'HANDLER_ERROR',
  'NOT_AUTHENTICATED',
  'NOT_IN_GROUP',
  'NOT_HOST',
  'INVALID_NEW_HOST',
  'MEMBER_NOT_FOUND',
  'SAME_HOST',
  'CREATE_FAILED',
  'JOIN_FAILED',
  'LEAVE_FAILED',
  'PROTOCOL_VERSION_MISMATCH',
  'syncplay.create_failed',
  'syncplay.join_failed',
  'syncplay.leave_failed',
  'syncplay.group_limit_reached',
  'syncplay.group_not_found',
  'syncplay.invalid_password',
  'syncplay.group_full',
  'syncplay.queue_limit_exceeded',
]);

/**
 * True if `code` is one of the 20 advertised SyncPlay error names; narrows a
 * free wire `string` to {@link SyncPlayErrorCode} at runtime (syncplay-030 —
 * the union alone cannot narrow, and consumers on mobile/ui hand-roll this
 * check today). Built from {@link ALL_SYNCPLAY_ERROR_CODES}, the pinned
 * mirror of the catalogue the union declares, so it agrees with the type by
 * construction.
 *
 * `'UNKNOWN'` reads `false`: the fallback sentinel `SyncPlayClient.handleError`
 * folds missing/malformed codes to is intentionally OUTSIDE the union (the
 * LW-081 fold law — unchanged by this export), and any non-wire string
 * reads `false` the same way. `error_code` itself keeps its free-`string`
 * wire typing (parse-don't-validate); this guard is opt-in narrowing, not a
 * wire change.
 */
export function isSyncPlayErrorCode(code: string): code is SyncPlayErrorCode {
  return (ALL_SYNCPLAY_ERROR_CODES as readonly string[]).includes(code);
}

/** ERROR message (Messages::error). */
export interface ErrorPayload {
  /** Live emitters set ONLY `error_code` (`Messages::error` delegates even
   *  `SyncPlayManager::sendError` to it); `code` below is the RETIRED
   *  historical field name — read last, for tolerance of stale senders.
   *  The advertised names are typed by {@link SyncPlayErrorCode} (re-export
   *  above); the field stays `string` because the wire must tolerate any
   *  future server-emitted code. */
  error_code?: string;
  code?: string;
  message: string;
  details?: Record<string, unknown>;
}

/**
 * INFO message (Messages::info / broadcastToGroup INFO). A member JOIN is
 * delivered as an INFO carrying `member_id` + `member_name` — the server does
 * NOT emit a dedicated `syncplay_member_joined` type (that is a Tizen invention).
 */
export interface InfoPayload {
  message: string;
  member_id?: string;
  member_name?: string;
  data?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Compile-time dispatch tie (S-sp-012, finding syncplay-010)
// ---------------------------------------------------------------------------

/**
 * The payload interface {@link SyncPlayClient.dispatch} accepts for each
 * message type this client ENCODES. Before this map the dispatch parameter
 * was a plain `Record<string, unknown>` and the payload interfaces above were
 * documentation, not contract: nothing stopped a sender from shipping a field
 * its type does not carry, or omitting one it requires. `dispatch` is now
 * generic over this map, so every sender call site is checked against its
 * type's payload at compile time — and a type with no honest OUTBOUND
 * producer (the server→client frames) is not dispatchable at all.
 *
 * `TIME_SYNC` rides the bare-request spelling `Record<string, never>`: the
 * request seam (S-sp-010) ships `{}` and `handleTimeSync` derives the
 * requester from the authenticated connection (S289), so there is no request
 * payload interface to name — the empty record IS the honest shape, the same
 * one {@link GroupListPayload} spells for `GROUP_LIST`.
 */
export type SyncPlayOutboundPayloadByType = {
  [SYNCPLAY_MESSAGE_TYPES.GROUP_CREATE]: GroupCreatePayload;
  [SYNCPLAY_MESSAGE_TYPES.GROUP_JOIN]: GroupJoinPayload;
  [SYNCPLAY_MESSAGE_TYPES.GROUP_LEAVE]: GroupLeavePayload;
  [SYNCPLAY_MESSAGE_TYPES.GROUP_LIST]: GroupListPayload;
  [SYNCPLAY_MESSAGE_TYPES.PLAYBACK_PLAY]: PlaybackPlayPayload;
  [SYNCPLAY_MESSAGE_TYPES.PLAYBACK_PAUSE]: PlaybackPausePayload;
  [SYNCPLAY_MESSAGE_TYPES.PLAYBACK_SEEK]: PlaybackSeekPayload;
  [SYNCPLAY_MESSAGE_TYPES.PLAYBACK_QUEUE]: PlaybackQueuePayload;
  [SYNCPLAY_MESSAGE_TYPES.PLAYBACK_SYNC]: PlaybackSyncPayload;
  [SYNCPLAY_MESSAGE_TYPES.CHAT]: ChatPayload;
  [SYNCPLAY_MESSAGE_TYPES.TYPING]: TypingPayload;
  [SYNCPLAY_MESSAGE_TYPES.HOST_TRANSFER]: HostTransferPayload;
  [SYNCPLAY_MESSAGE_TYPES.TIME_PING]: TimePingPayload;
  [SYNCPLAY_MESSAGE_TYPES.TIME_SYNC]: Record<string, never>;
};

/**
 * The mirror roster for the INBOUND side: the exported payload interface each
 * `handleIncoming` arm reconstructs. The arms arrive as {@link RawMessage}
 * (every payload field `unknown` — parse, don't cast, SPEC §2), so each
 * handler builds its typed local ONLY from values that passed their runtime
 * guard — replacing the pre-S-sp-012 `msg as Partial<X>` casts that named a
 * type for the frame before validating it. This map is the routing contract
 * the arms document against; the command/state-report arms
 * (`playback_play`/`pause`/`seek`/`sync`, `typing`, `host_transfer`) read
 * their fields directly off the raw record and ride the same interfaces on
 * the outbound side above, where this client is the producer.
 */
export type SyncPlayInboundPayloadByType = {
  [SYNCPLAY_MESSAGE_TYPES.GROUP_STATE]: GroupStatePayload;
  [SYNCPLAY_MESSAGE_TYPES.GROUP_LIST]: GroupListResponsePayload;
  [SYNCPLAY_MESSAGE_TYPES.CHAT]: ChatBroadcastPayload;
  [SYNCPLAY_MESSAGE_TYPES.PLAYBACK_QUEUE]: QueueBroadcastPayload;
  [SYNCPLAY_MESSAGE_TYPES.HOST_ELECT]: HostElectPayload;
  [SYNCPLAY_MESSAGE_TYPES.TIME_PONG]: TimePongPayload;
  [SYNCPLAY_MESSAGE_TYPES.TIME_SYNC]: TimeSyncPayload;
  [SYNCPLAY_MESSAGE_TYPES.ERROR]: ErrorPayload;
  [SYNCPLAY_MESSAGE_TYPES.INFO]: InfoPayload;
};

/**
 * A decoded raw message: the receiver-side envelope plus arbitrary payload
 * fields. Built on `WireEnvelope` (not `BaseMessage`) because decoding
 * legitimately yields frames without a `protocol_version` stamp — honest
 * typing per phlix-syncplay-007 / S-syncplay-07.
 */
export type RawMessage = WireEnvelope & Record<string, unknown>;

/**
 * A decoded frame the client does not orchestrate: one whose `type` is NOT one
 * of the 19 canonical SyncPlay types, or one of the four canonical types that
 * have no inbound dispatcher case (see
 * {@link SyncPlayClientOptions.onUnknownFrame} — the full routing law).
 *
 * Surfaced via {@link SyncPlayClientOptions.onUnknownFrame} (S298): consumers
 * routing non-SyncPlay vocabulary (e.g. the hub relay's `pending_command`
 * frames) receive them here, untouched and unvalidated. The `type` is a plain
 * string precisely so a consumer can compare it against its own vocabulary
 * without a cast.
 */
export type UnknownFrame = {
  type: string;
  protocol_version?: number;
  timestamp?: number;
} & Record<string, unknown>;
