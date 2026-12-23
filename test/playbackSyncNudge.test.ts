/**
 * M-SYNCPLAY-08 — `handlePlaybackSync` delivers the producer's S446 `nudge`.
 *
 * The server's owner-ruled soft-desync correction ("a rate-limited NUDGE —
 * never a seek", phlix-server `src/Session/SyncPlay/GroupState.php:39`)
 * rides the existing `syncplay_playback_sync` frame family as an ADDITIVE
 * object (S417 outbound rule). The library extracted exactly four fields
 * (`member_id`, `position`, `is_playing`, `server_time`) and dropped the
 * object on the floor: embedders could not nudge playRate at all without
 * sniffing raw frames around `handleIncoming`, stranding the policy on the
 * wire's last hop.
 *
 * Fixture provenance (fixtures = producer bytes law):
 *  - DIRECTED_NUDGE_* frames are copied from `sendOutOfSyncNudge()` —
 *    phlix-server `src/Session/SyncPlay/SyncPlayManager.php:1569-1585`
 *    (@84e55800): payload keys member_id(:1570) group_id(:1571)
 *    current_media_id(:1572) position(:1573) is_playing(:1574)
 *    server_time(:1575, `time()` — the :8097 seconds quirk, §8.4)
 *    nudge(:1576-1584); envelope keys type/protocol_version/timestamp
 *    stamped by `Messages::frame()` (`src/Session/SyncPlay/Messages.php`).
 *    Values follow the constants the emitter interpolates: suggested_rate
 *    1 ± `GroupState::NUDGE_RATE_STEP` 0.1 (`GroupState.php:167`),
 *    tolerance_ms `POSITION_TOLERANCE` 2000 (`GroupState.php:124`),
 *    cooldown_ms `NUDGE_COOLDOWN_MS` 1000 (`GroupState.php:145`).
 *  - GROUP_ECHO_FRAME mirrors the UNCHANGED broadcast to the whole group,
 *    `SyncPlayManager.php:1517-1524` — same type, HOST-stamped, NO nudge.
 *  - HUB_ECHO_FRAME mirrors the `:8804` relay's canonical reply,
 *    phlix-hub `src/SyncPlay/SyncPlayRelayWorker.php:1673-1680`
 *    (@f85f48ec) — `server_time` in ms (:1679); the hub produces no
 *    nudge at all (SPEC §8.4), so `nudge` is ABSENT, never zeroed.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

import { describe, it, expect } from 'vitest';
import { SyncPlayClient } from '../src/client';
import { SYNCPLAY_MESSAGE_TYPES, type PlaybackSyncNudge } from '../src/messages';

interface SyncDelivery {
  memberId: string;
  position: number;
  isPlaying: boolean;
  serverTime: number;
  /** Arity probe: whether the producer frame carried a `nudge` key at all. */
  nudgeReceived: boolean;
  nudge: PlaybackSyncNudge | undefined;
}

function makeClient(memberId = 'me') {
  const syncs: SyncDelivery[] = [];
  const client = new SyncPlayClient({
    send: () => {},
    now: () => 1000,
    memberId,
    memberName: 'Tester',
    onPlaybackSync: (mid, position, isPlaying, serverTime, nudge) =>
      syncs.push({
        memberId: mid,
        position,
        isPlaying,
        serverTime,
        nudgeReceived: nudge !== undefined,
        nudge,
      }),
  });
  // LW-044 (SPEC §4 Grouped-delivery law): playback_sync is room-scoped
  // fan-out — honest producers broadcast to joined members. Seed the room
  // with an UNKNOWN duration: this file pins position PASSTHROUGH, so no
  // clamp ceiling may apply.
  client.handleIncoming({
    type: SYNCPLAY_MESSAGE_TYPES.GROUP_STATE,
    protocol_version: 1,
    your_id: memberId,
    group: { group_id: 'sp_nudge_room', host_id: 'host-1', members: [] },
  });
  return { client, syncs };
}

function feed(client: SyncPlayClient, frame: Record<string, unknown>): void {
  client.handleIncoming(frame);
}

/** Envelope `Messages::frame()` owns: type + protocol_version + ms timestamp. */
function envelope(fields: Record<string, unknown>): Record<string, unknown> {
  return { type: SYNCPLAY_MESSAGE_TYPES.PLAYBACK_SYNC, protocol_version: 1, timestamp: 1788300111222, ...fields };
}

/** Verbatim `sendOutOfSyncNudge()` bytes — member behind (drift_ms > 0). */
const DIRECTED_NUDGE_BEHIND = envelope({
  member_id: 'drifter-1',
  group_id: 'sp_nudge_room',
  current_media_id: 'media_42',
  position: 90000,
  is_playing: true,
  server_time: 1788300111,
  nudge: {
    drift_ms: 3500,
    direction: 'behind',
    suggested_rate: 1.1,
    tolerance_ms: 2000,
    cooldown_ms: 1000,
  },
});

/** Same emitter, ahead branch: drift < 0 → 'ahead', rate 1 − 0.1 (`:1579-1581`). */
const DIRECTED_NUDGE_AHEAD = envelope({
  member_id: 'drifter-1',
  group_id: 'sp_nudge_room',
  current_media_id: 'media_42',
  position: 90000,
  is_playing: true,
  server_time: 1788300111,
  nudge: {
    drift_ms: -2800,
    direction: 'ahead',
    suggested_rate: 0.9,
    tolerance_ms: 2000,
    cooldown_ms: 1000,
  },
});

/** Group echo (`SyncPlayManager.php:1517-1524`): host-stamped, NO nudge key. */
const GROUP_ECHO_FRAME = envelope({
  member_id: 'host-1',
  group_id: 'sp_nudge_room',
  current_media_id: 'media_42',
  position: 90000,
  is_playing: true,
  server_time: 1788300111,
});

/** Hub relay reply (`SyncPlayRelayWorker.php:1673-1680`): ms stamp, NO nudge. */
const HUB_ECHO_FRAME = envelope({
  member_id: 'hub-client-1',
  group_id: 'living-room',
  current_media_id: null,
  position: 0,
  is_playing: false,
  server_time: 1788300111222,
});

describe('M-SYNCPLAY-08 — the S446 nudge payload survives the library boundary', () => {
  it('the directed frame delivers the full nudge object as the 5th onPlaybackSync argument', () => {
    const { client, syncs } = makeClient('drifter-1');
    feed(client, DIRECTED_NUDGE_BEHIND);

    expect(syncs).toHaveLength(1);
    const delivery = syncs[0]!;
    // RED before the fix: handlePlaybackSync extracted only 4 fields.
    expect(delivery.nudgeReceived, 'nudge was silently dropped (M-SYNCPLAY-08)').toBe(true);
    expect(delivery.nudge).toEqual({
      drift_ms: 3500,
      direction: 'behind',
      suggested_rate: 1.1,
      tolerance_ms: 2000,
      cooldown_ms: 1000,
    });
    // The frame's own state fields keep flowing exactly as before.
    expect(delivery.memberId).toBe('drifter-1');
    expect(delivery.position).toBe(90000);
    expect(delivery.isPlaying).toBe(true);
    // :8097 seconds quirk normalized to ms at the boundary (M-SYNCPLAY-04 law).
    expect(delivery.serverTime).toBe(1788300111000);
  });

  it('the ahead branch carries negative drift and rate 1−0.1 verbatim', () => {
    const { client, syncs } = makeClient('drifter-1');
    feed(client, DIRECTED_NUDGE_AHEAD);

    expect(syncs[0]!.nudge).toEqual({
      drift_ms: -2800,
      direction: 'ahead',
      suggested_rate: 0.9,
      tolerance_ms: 2000,
      cooldown_ms: 1000,
    });
  });

  it('the group echo carries NO nudge — undefined, never a fabricated object (absent ≠ empty)', () => {
    const { client, syncs } = makeClient('host-1');
    feed(client, GROUP_ECHO_FRAME);

    expect(syncs).toHaveLength(1);
    expect(syncs[0]!.nudgeReceived).toBe(false);
    expect(syncs[0]!.nudge).toBeUndefined();
    // Echo law untouched: host-stamped state still delivered, seconds → ms.
    expect(syncs[0]!.memberId).toBe('host-1');
    expect(syncs[0]!.serverTime).toBe(1788300111000);
  });

  it('hub-relay frames keep §8.4 truth: ms passthrough and nudge always undefined', () => {
    const { client, syncs } = makeClient('hub-client-1');
    feed(client, HUB_ECHO_FRAME);

    expect(syncs).toHaveLength(1);
    expect(syncs[0]!.nudge).toBeUndefined();
    // Hub ms stamp passes through serverTimeToMs untouched.
    expect(syncs[0]!.serverTime).toBe(1788300111222);
  });

  it('a present-but-partial nudge narrows per-field like normalizeQueue (nothing invented)', () => {
    const { client, syncs } = makeClient('drifter-1');
    feed(
      client,
      envelope({
        member_id: 'drifter-1',
        position: 1000,
        is_playing: false,
        server_time: 1788300111,
        nudge: { drift_ms: 2500, direction: 'sideways', suggested_rate: 'fast' },
      }),
    );

    const nudge = syncs[0]!.nudge!;
    expect(syncs[0]!.nudgeReceived).toBe(true);
    expect(nudge.drift_ms).toBe(2500);
    // Literal-pair validated: a foreign direction is dropped, not passed through.
    expect(nudge.direction).toBeUndefined();
    expect(nudge.suggested_rate).toBeUndefined();
    expect(nudge.tolerance_ms).toBeUndefined();
    expect(nudge.cooldown_ms).toBeUndefined();
    // And the state half of the frame still delivered (drop-garbage-keep-state).
    expect(syncs[0]!.position).toBe(1000);
  });

  it('a non-object nudge on a hand-built frame degrades to undefined, not a throw', () => {
    const { client, syncs } = makeClient('drifter-1');
    feed(client, { ...GROUP_ECHO_FRAME, member_id: 'drifter-1', nudge: 'nope' });

    expect(syncs[0]!.nudge).toBeUndefined();
    expect(syncs[0]!.memberId).toBe('drifter-1');
  });

  it('legacy 4-argument consumers keep working untouched (additive, BREAKING-free)', () => {
    const seen: Array<[string, number, boolean, number]> = [];
    const client = new SyncPlayClient({
      send: () => {},
      now: () => 1000,
      memberId: 'drifter-1',
      memberName: 'Tester',
      // Exactly the pre-fix signature — typechecks against the widened hook.
      onPlaybackSync: (memberId, position, isPlaying, serverTime) =>
        seen.push([memberId, position, isPlaying, serverTime]),
    });
    // LW-044: grouped premise (see makeClient).
    client.handleIncoming({
      type: SYNCPLAY_MESSAGE_TYPES.GROUP_STATE,
      protocol_version: 1,
      your_id: 'drifter-1',
      group: { group_id: 'sp_nudge_room', host_id: 'host-1', members: [] },
    });
    feed(client, DIRECTED_NUDGE_BEHIND);

    expect(seen).toEqual([['drifter-1', 90000, true, 1788300111000]]);
  });
});

/**
 * S-syncplay-14 (finding phlix-syncplay-017, CONSUMER R-003) — the DEDICATED
 * `onNudge` option surface. The nudge rode ONLY `onPlaybackSync`'s 5th
 * positional argument, and both adopting consumers (phlix-ui
 * `src/api/syncplay.ts:931-938`, phlix-tizen `src/stores/useSyncPlayStore.ts:767-768`
 * — their repos' wiring rows, cited from the review at that era) bound fewer
 * parameters and collapsed the server's directed rate-policy away. A named
 * callback makes the policy un-missable; consumer wiring stays their rows.
 */
describe('S-syncplay-14 — dedicated onNudge hook: the S446 policy is un-missable at the option surface', () => {
  type HookEvent =
    | { hook: 'sync'; memberId: string; nudge: PlaybackSyncNudge | undefined }
    | { hook: 'nudge'; memberId: string; nudge: PlaybackSyncNudge }
    | { hook: 'dropped'; reason: unknown };

  function makeHookedClient(
    memberId = 'drifter-1',
    opts: { joinRoom?: boolean; collapseSync?: boolean } = {},
  ) {
    const events: HookEvent[] = [];
    const client = new SyncPlayClient({
      send: () => {},
      now: () => 1000,
      memberId,
      memberName: 'Tester',
      onFrameDropped: (reason) => events.push({ hook: 'dropped', reason }),
      // The 4-param arm reproduces the historical consumer collapse shape
      // (phlix-ui bound four args and `void`-ed the extras; tizen bound
      // three) — the class of adoption that lost the policy half.
      onPlaybackSync: opts.collapseSync
        ? (mid, position, isPlaying, serverTime) => {
            void position;
            void isPlaying;
            void serverTime;
            events.push({ hook: 'sync', memberId: mid, nudge: undefined });
          }
        : (mid, _position, _isPlaying, _serverTime, nudge) =>
            events.push({ hook: 'sync', memberId: mid, nudge }),
      onNudge: (mid, nudge) => events.push({ hook: 'nudge', memberId: mid, nudge }),
    });
    if (opts.joinRoom !== false) {
      // LW-044 grouped-delivery premise (see makeClient); explicit `members`
      // per the S-syncplay-24 refusal law.
      client.handleIncoming({
        type: SYNCPLAY_MESSAGE_TYPES.GROUP_STATE,
        protocol_version: 1,
        your_id: memberId,
        group: { group_id: 'sp_nudge_room', host_id: 'host-1', members: [] },
      });
    }
    return { client, events };
  }

  it('a directed frame fires onNudge ONCE, after onPlaybackSync, with the SAME normalized object', () => {
    const { client, events } = makeHookedClient('drifter-1');
    feed(client, DIRECTED_NUDGE_BEHIND);

    expect(events.map((e) => e.hook)).toEqual(['sync', 'nudge']);
    const syncEvent = events[0] as Extract<HookEvent, { hook: 'sync' }>;
    const nudgeEvent = events[1] as Extract<HookEvent, { hook: 'nudge' }>;
    // One normalization, shared reference — both surfaces carry the same policy.
    expect(nudgeEvent.nudge).toBe(syncEvent.nudge);
    expect(nudgeEvent.memberId).toBe('drifter-1');
    expect(nudgeEvent.nudge).toEqual({
      drift_ms: 3500,
      direction: 'behind',
      suggested_rate: 1.1,
      tolerance_ms: 2000,
      cooldown_ms: 1000,
    });
  });

  it('the group echo and the hub-relay frame fire NO onNudge (state-only frames keep single-callback delivery)', () => {
    const host = makeHookedClient('host-1');
    feed(host.client, GROUP_ECHO_FRAME);
    expect(host.events.map((e) => e.hook)).toEqual(['sync']);

    const hub = makeHookedClient('hub-client-1');
    feed(hub.client, HUB_ECHO_FRAME);
    expect(hub.events.map((e) => e.hook)).toEqual(['sync']);
  });

  it('a 4-parameter onPlaybackSync binder — the exact collapse shape that lost the policy — still receives it here', () => {
    const { client, events } = makeHookedClient('drifter-1', { collapseSync: true });
    feed(client, DIRECTED_NUDGE_BEHIND);

    expect(events.map((e) => e.hook)).toEqual(['sync', 'nudge']);
    const nudgeEvent = events[1] as Extract<HookEvent, { hook: 'nudge' }>;
    expect(nudgeEvent.memberId).toBe('drifter-1');
    expect(nudgeEvent.nudge).toEqual({
      drift_ms: 3500,
      direction: 'behind',
      suggested_rate: 1.1,
      tolerance_ms: 2000,
      cooldown_ms: 1000,
    });
  });

  it('presence is the policy: a present-but-partial nudge still fires (narrowed per-field); a non-object nudge never fires one', () => {
    const { client, events } = makeHookedClient('drifter-1');
    feed(
      client,
      envelope({
        member_id: 'drifter-1',
        position: 1000,
        is_playing: false,
        server_time: 1788300111,
        nudge: { drift_ms: 2500, direction: 'sideways', suggested_rate: 'fast' },
      }),
    );
    const partial = events[1] as Extract<HookEvent, { hook: 'nudge' }>;
    expect(partial.hook).toBe('nudge');
    expect(partial.nudge).toEqual({
      drift_ms: 2500,
      direction: undefined,
      suggested_rate: undefined,
      tolerance_ms: undefined,
      cooldown_ms: undefined,
    });

    feed(client, { ...GROUP_ECHO_FRAME, member_id: 'drifter-1', nudge: 'nope' });
    expect(events.filter((e) => e.hook === 'nudge')).toHaveLength(1);
  });

  it('purity: a refused frame (LW-044 no-group) reaches neither hook — only onFrameDropped', () => {
    const { client, events } = makeHookedClient('drifter-1', { joinRoom: false });
    feed(client, DIRECTED_NUDGE_BEHIND);

    expect(events).toEqual([{ hook: 'dropped', reason: 'malformed' }]);
  });
});

/**
 * S-sp-007 (finding phlix-syncplay-005) — the DIRECTED-FRAME IDENTITY TEST.
 *
 * A `nudge` is rate policy addressed to exactly ONE member. Both the wire and
 * this library's own published types say so: the `:8097` emitter stamps the
 * directed frame with the RECIPIENT's id (phlix-server
 * `SyncPlayManager.php:1570` @84e55800 — "the recipient is the one nudged"),
 * {@link PlaybackSyncPayload} spells the identifier as
 * "`member_id === your id` + `nudge` present identifies the directed frame"
 * (src/messages.ts:375-377), and SPEC §4.2 scopes the object to "directed
 * frames ONLY". `handlePlaybackSync` nevertheless normalized whatever the key
 * held with no identity test at all — while the SAME handler already refuses a
 * non-string `member_id` (LW-041b), i.e. it gated the field's TYPE and never
 * its BEARER. On a healthy wire the difference is invisible (no producer
 * unicasts a correction to a non-recipient); on a buggy or hostile carrier
 * that mis-fans one directed frame to the room, EVERY member applies a foreign
 * member's rate correction at once.
 *
 * The tightening therefore changes no event SHAPE: a frame this client is not
 * the addressee of simply keeps the treatment an echo already has — 5th
 * argument `undefined` (the normalized value dropped, never a narrowed shell),
 * `onNudge` silent. Its STATE half still delivers untouched, because the
 * re-anchor law (S294: this type is a server-echoed report every member
 * consumes, sender included) is about position, not policy — and the frame is
 * not refused, so `onFrameDropped` stays out of it.
 */
describe('S-sp-007 — the nudge is gated on the directed-frame identity: foreign stamp, no policy', () => {
  type GatedEvent =
    | {
        hook: 'sync';
        memberId: string;
        position: number;
        isPlaying: boolean;
        serverTime: number;
        nudgeReceived: boolean;
        nudge: PlaybackSyncNudge | undefined;
      }
    | { hook: 'nudge'; memberId: string; nudge: PlaybackSyncNudge }
    | { hook: 'dropped'; reason: unknown };

  function makeGatedClient(memberId: string) {
    const events: GatedEvent[] = [];
    const client = new SyncPlayClient({
      send: () => {},
      now: () => 1000,
      memberId,
      memberName: 'Tester',
      onFrameDropped: (reason) => events.push({ hook: 'dropped', reason }),
      onPlaybackSync: (mid, position, isPlaying, serverTime, nudge) =>
        events.push({
          hook: 'sync',
          memberId: mid,
          position,
          isPlaying,
          serverTime,
          nudgeReceived: nudge !== undefined,
          nudge,
        }),
      onNudge: (mid, nudge) => events.push({ hook: 'nudge', memberId: mid, nudge }),
    });
    // LW-044 grouped-delivery premise + unknown-duration room (see makeClient).
    client.handleIncoming({
      type: SYNCPLAY_MESSAGE_TYPES.GROUP_STATE,
      protocol_version: 1,
      your_id: memberId,
      group: { group_id: 'sp_nudge_room', host_id: 'host-1', members: [] },
    });
    return { client, events };
  }

  /** The emitter's OWN bytes, delivered to the wrong pair of eyes. */
  it('a directed frame mis-fanned to a non-recipient delivers NO nudge and fires NO onNudge', () => {
    const { client, events } = makeGatedClient('innocent-1');
    feed(client, DIRECTED_NUDGE_BEHIND); // member_id 'drifter-1' — not this client

    // RED before the gate: the room got ['sync','nudge'] — a policy it was
    // never addressed.
    expect(events.map((e) => e.hook)).toEqual(['sync']);
    const sync = events[0] as Extract<GatedEvent, { hook: 'sync' }>;
    expect(sync.nudgeReceived, 'foreign nudge still flowed out the 5th arg (syncplay-005)').toBe(false);
    expect(sync.nudge).toBeUndefined();
  });

  it('the state half of that frame still delivers — the gate drops the policy, not the report', () => {
    const { client, events } = makeGatedClient('innocent-1');
    feed(client, DIRECTED_NUDGE_BEHIND);

    const sync = events[0] as Extract<GatedEvent, { hook: 'sync' }>;
    expect(sync.memberId).toBe('drifter-1');
    expect(sync.position).toBe(90000);
    expect(sync.isPlaying).toBe(true);
    // :8097 seconds → ms normalization is a state law, untouched by the gate.
    expect(sync.serverTime).toBe(1788300111000);
  });

  it('a gated nudge is not a refused frame: onFrameDropped stays silent', () => {
    const { client, events } = makeGatedClient('innocent-1');
    feed(client, DIRECTED_NUDGE_BEHIND);

    expect(events.filter((e) => e.hook === 'dropped')).toEqual([]);
  });

  it('a partial nudge on a foreign frame is dropped WHOLE — no narrowed shell leaks past the gate', () => {
    const { client, events } = makeGatedClient('innocent-1');
    feed(
      client,
      envelope({
        member_id: 'drifter-1',
        position: 1000,
        is_playing: false,
        server_time: 1788300111,
        nudge: { drift_ms: 2500, direction: 'behind' },
      }),
    );

    // Pre-gate this was `{ drift_ms: 2500, direction: 'behind', … }` — the
    // narrowing ran on a frame the client has no business acting on.
    expect((events[0] as Extract<GatedEvent, { hook: 'sync' }>).nudge).toBeUndefined();
    expect(events.map((e) => e.hook)).toEqual(['sync']);
  });

  it('own-id delivery is UNCHANGED: the addressee still gets one shared object on both surfaces', () => {
    const { client, events } = makeGatedClient('drifter-1');
    feed(client, DIRECTED_NUDGE_BEHIND);

    expect(events.map((e) => e.hook)).toEqual(['sync', 'nudge']);
    const sync = events[0] as Extract<GatedEvent, { hook: 'sync' }>;
    const nudgeEvent = events[1] as Extract<GatedEvent, { hook: 'nudge' }>;
    expect(nudgeEvent.nudge).toBe(sync.nudge);
    expect(nudgeEvent.nudge).toEqual({
      drift_ms: 3500,
      direction: 'behind',
      suggested_rate: 1.1,
      tolerance_ms: 2000,
      cooldown_ms: 1000,
    });
  });

  it('the gate keys on the CURRENT identity, not the ctor id (SPEC §9.2 adoption seam)', () => {
    const { client, events } = makeGatedClient('relay-1');
    // A hub re-dial re-stamps the member; every identity decision follows the
    // adopted id (adoptServerIdentity docblock) — this gate is one of them.
    expect(client.adoptServerIdentity('drifter-1')).toBe(true);
    feed(client, DIRECTED_NUDGE_BEHIND);

    expect(events.map((e) => e.hook)).toEqual(['sync', 'nudge']);
  });
});
