/**
 * dist.test — smoke test for the BUILT entry (S-sp-016, finding syncplay-017).
 *
 * Every other suite in this directory imports `../src/*`, so a build that
 * misassembles or trims the published surface — an export present in src but
 * missing from the bundle, a UMD wrapper that stops delivering its global, a
 * d.ts graph that no longer resolves — stayed green while shipping broken
 * artifacts. This file closes that gap: it reaches the package the way a
 * CONSUMER does, through the package.json `exports` map, and pins the shipped
 * dist/ against the src/ suite's blind spot. Three legs:
 *
 *  - D1 (runtime, ES): `import * as pkg from '@phlix/syncplay'` resolves via
 *    the exports map to `dist/phlix-syncplay.js` (typed by
 *    `dist/index.d.ts`) — the exact pair a bundler/Node consumer lands on.
 *    A representative export set must exist and a framing encode→decode
 *    round-trip must run THROUGH THE BUNDLE, proving the built artifact
 *    executes, not merely that the file parses.
 *  - D2 (runtime + text, UMD): `dist/phlix-syncplay.umd.cjs` must `require()`
 *    from Node (the CommonJS exports branch of the UMD wrapper) and expose the
 *    SAME named-export set as the ES namespace; its browser-global branch
 *    must assign to `PhlixSyncPlay` (the `name` in vite.config.ts lib build)
 *    — pinned by regex on the shipped banner text, since no browser runs
 *    here to observe the global.
 *  - D3 (compile-time, payload types): literals `satisfies` the packaged
 *    payload/envelope interfaces and the `SyncPlayErrorCode` re-export is
 *    exercised through the package name. vitest strips annotations, so this
 *    leg reddens at `npm run typecheck` (and at `npm run build`, whose first
 *    gate is tsc), never as a passing-but-vacuous test run — the L1 posture
 *    established by test/errorCodeUnion.test.ts. A d.ts graph that fails to
 *    resolve (e.g. the required @phlix/contracts peer going missing) is a
 *    TS2307 here.
 *
 * Tooth (verified at landing, scratch rebuild): removing `export * from
 * './time-sync'` from src/index.ts, rebuilding in a scratch copy, and running
 * this file reddens D1 and D2 (TimeSync and the pinger surface vanish from
 * both bundles) — the fake export-removal plant the step demands.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as pkg from '@phlix/syncplay';
import type {
  ErrorPayload,
  GroupCreatePayload,
  PlaybackSeekPayload,
  SyncPlayErrorCode,
  SyncPlayMessageType,
  WireEnvelope,
} from '@phlix/syncplay';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);

/**
 * The representative export set (finding syncplay-017): the two classes the
 * package exists to ship, the message-type catalogue + guard, the protocol
 * version, the framing codec, and the pinger helpers. An export-removal
 * plant against ANY of these reddens D1/D2 in both bundle formats.
 */
const REPRESENTATIVE = [
  'SyncPlayClient',
  'TimeSync',
  'SYNCPLAY_MESSAGE_TYPES',
  'ALL_MESSAGE_TYPES',
  'PROTOCOL_VERSION',
  'isValidMessageType',
  'isSyncPlayErrorCode',
  'ALL_SYNCPLAY_ERROR_CODES',
  'encodeMessage',
  'decodeMessage',
  'serializeMessage',
  'isCanonicalFrame',
  'startPinger',
  'timePingAllowed',
  'OFFSET_SAMPLE_COUNT',
] as const;

describe('dist smoke — the built entry a consumer actually imports', () => {
  it('D1: the ES bundle behind the package name exports the representative set', () => {
    // The package-name import resolving AT ALL is half the assertion: the
    // exports map (types → dist/index.d.ts, import → dist/phlix-syncplay.js)
    // must stay coherent or this module never loads.
    for (const name of REPRESENTATIVE) {
      expect(pkg, `missing ES export: ${name}`).toHaveProperty(name);
    }
    expect(typeof pkg.SyncPlayClient).toBe('function');
    expect(typeof pkg.TimeSync).toBe('function');
    expect(typeof pkg.isValidMessageType).toBe('function');
    expect(typeof pkg.isSyncPlayErrorCode).toBe('function');
  });

  it('D1: the bundle executes — framing round-trip through the built code', () => {
    // Not a name check: this RUNS the shipped bundle end-to-end (encode →
    // JSON → decode) and pins the stamped envelope law on the wire.
    expect(pkg.PROTOCOL_VERSION).toBe(1);
    expect(pkg.SYNCPLAY_MESSAGE_TYPES.GROUP_CREATE).toBe('syncplay_group_create');
    expect(Object.isFrozen(pkg.ALL_MESSAGE_TYPES)).toBe(true);
    expect(pkg.isValidMessageType('syncplay_group_join')).toBe(true);
    expect(pkg.isValidMessageType('not_a_syncplay_type')).toBe(false);

    const frame = pkg.encodeMessage(
      'syncplay_chat',
      { group_id: 'g1', member_id: 'm1', message: 'hello' },
      () => 1000,
    );
    expect(pkg.decodeMessage(JSON.stringify(frame))).toMatchObject({
      type: 'syncplay_chat',
      protocol_version: 1,
      group_id: 'g1',
      message: 'hello',
      timestamp: 1000,
    });
  });

  it('D2: the UMD CJS branch requires() with the same named-export set', () => {
    const umd = require(join(REPO_ROOT, 'dist', 'phlix-syncplay.umd.cjs')) as Record<
      string,
      unknown
    >;
    for (const name of REPRESENTATIVE) {
      expect(umd, `missing UMD export: ${name}`).toHaveProperty(name);
    }
    // The two formats must not drift: whatever the ES namespace names, the
    // UMD exports object names — a one-format-only export loss is red here.
    expect(Object.keys(umd).sort()).toEqual(Object.keys(pkg).sort());
  });

  it('D2: the UMD wrapper still assigns the PhlixSyncPlay browser global', () => {
    const text = readFileSync(join(REPO_ROOT, 'dist', 'phlix-syncplay.umd.cjs'), 'utf8');
    // The global branch of the wrapper is `t(e.PhlixSyncPlay={})` in the
    // minified banner (vite.config.ts lib name 'PhlixSyncPlay'); the minifier
    // may rename the parameters, so the durable pin is the member assignment,
    // inside the wrapper preamble only — not a stray comment mention.
    expect(text).toMatch(/^\(function\(/);
    const preamble = text.slice(0, 500);
    expect(preamble).toMatch(/PhlixSyncPlay\s*=\s*\{\}/);
    // The ES bundle must NOT claim a global — UMD-only posture.
    expect(readFileSync(join(REPO_ROOT, 'dist', 'phlix-syncplay.js'), 'utf8')).not.toMatch(
      /PhlixSyncPlay/,
    );
  });

  it('D3: payload types compile through the packaged d.ts graph', () => {
    // Compile-time leg: these annotations are checked by `npm run typecheck`
    // and `npm run build` (tsc gate first) — vitest would run this file even
    // if the literals stopped fitting the interfaces, which is why the same
    // shapes are typed, not just constructed. The `satisfies` posture follows
    // test/errorCodeUnion.test.ts L1/WIRE_PINNED.
    const create = { group_name: 'movie-night' } as const satisfies GroupCreatePayload;
    const seek = {
      group_id: 'g1',
      member_id: 'm1',
      from_position: 0,
      to_position: 42,
    } as const satisfies PlaybackSeekPayload;
    const error = { error_code: 'NOT_HOST', message: 'not the host' } as const satisfies ErrorPayload;
    const envelope: WireEnvelope = { type: 'syncplay_group_state' };
    const messageType: SyncPlayMessageType = 'syncplay_playback_sync';
    // The contracts re-export reached through the PACKAGE NAME: the shipped
    // d.ts graph must resolve the peer for this line to compile (TS2307 if
    // the re-export or the peer pin breaks — phlix-syncplay-035 posture).
    const errorCode: SyncPlayErrorCode = 'syncplay.group_not_found';

    // Exercise the bindings so noUnusedLocals cannot prune the leg.
    expect([create.group_name, seek.to_position, error.error_code]).toEqual([
      'movie-night',
      42,
      'NOT_HOST',
    ]);
    expect(envelope.type).toBe('syncplay_group_state');
    expect(messageType).toBe('syncplay_playback_sync');
    expect(errorCode).toBe('syncplay.group_not_found');
  });
});
