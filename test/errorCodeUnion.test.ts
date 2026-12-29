/**
 * errorCodeUnion.
 *
 * LW-081 (review `syncplay__crossfe` finding 12): `error_code` travels as a
 * free string through `ErrorPayload`/`onError` (parse-don't-validate on an
 * external wire), while the TYPED union of the wire's error names lives in
 * `@phlix/contracts` as `SyncPlayErrorCode`. This package re-exports that
 * union from `src/messages.ts` so consumers can type-switch on it while
 * importing only THIS package. Three legs pin the seam:
 *
 *  - L1 (compile-time, enforced by `npm run typecheck` — vitest's esbuild
 *    strips annotations, so these assertions red the typecheck/build gate,
 *    never a passing-but-vacuous test run): the union reached via the
 *    PACKAGE NAME (`@phlix/syncplay`) equals the one reached DIRECT from
 *    contracts, both directions; and the era pin list type-checks against
 *    the packaged surface (`satisfies readonly Packaged[]` — a removed or
 *    rewired re-export is a typecheck error, a shrunken union reddens the
 *    pin's literals).
 *  - L2 (runtime): the contracts catalogue `SYNCPLAY_ERROR_CODES` equals the
 *    era pin — the 20 names measured at contracts `#v0.5.7` (SCREAMING
 *    legacy 12 ∪ dotted twins 8). An addition or deletion in the wire
 *    catalogue reddens here in both directions.
 *  - L3 (text): the COMMITTED `dist/messages.d.ts` ships the re-export and
 *    `dist/index.d.ts` still star-exports `./messages` — a src change that
 *    never reached the built surface (or a dropped carrier line) is red.
 *
 * syncplay-030 (S-sp-027) extends the seam with the runtime guard
 * `isSyncPlayErrorCode` and its single-source list `ALL_SYNCPLAY_ERROR_CODES`
 * (src/messages.ts, exported through `index.ts` via the star re-export):
 *
 *  - L4 (runtime + compile-time): the local list equals the contracts
 *    runtime catalogue `SYNCPLAY_ERROR_CODES` element-for-element (the
 *    cannot-drift pin: a missing name reddens here, an invented one
 *    reddens typecheck through the list's explicit union annotation), the
 *    guard is true for every pinned name, false for unknown names — and
 *    false for the client's `'UNKNOWN'` fold sentinel (the LW-081 fold law
 *    is unchanged by the guard's existence). Compile-time: a value narrowed
 *    by the guard must be assignable to the PACKAGED union (a dropped or
 *    widened predicate is a typecheck error); a narrowed-lie predicate is
 *    caught from the other side by L5's shipped-d.ts text plus the L4
 *    full-catalogue loop.
 *  - L5 (text): the COMMITTED `dist/messages.js` ships the guard and the
 *    list, `dist/messages.d.ts` declares the guard as a type predicate, and
 *    no ES bundle references `@phlix/contracts` at runtime — the guard is
 *    built from the LOCAL mirror, so the bundle's contracts-free posture
 *    (phlix-syncplay-035) holds after this step.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  SYNCPLAY_ERROR_CODES,
  type SyncPlayErrorCode as Direct,
} from '@phlix/contracts';
import type { SyncPlayErrorCode as Packaged } from '@phlix/syncplay';
import { ALL_SYNCPLAY_ERROR_CODES, isSyncPlayErrorCode } from '../src/messages';

const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));

type Equals<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** L1: both directions must resolve to `true` or this line does not compile. */
const ROUND_TRIP: Equals<Direct, Packaged> = true;

/**
 * L4 (compile-time half): a string narrowed by the guard must be assignable
 * to the PACKAGED union — a guard that drops its predicate or advertises a
 * wider target than the union is a compile error in the true branch below
 * (the code would still be `string`). The opposite lie (a predicate narrowed
 * to a SUBSET) cannot compile-fail here, so it is pinned from the other
 * side: L5 asserts the shipped `dist/messages.d.ts` literally declares
 * `code is SyncPlayErrorCode`, and the runtime loop below proves the guard
 * accepts the FULL catalogue, so the advertised target and the real one are
 * the same 20 names.
 */
function narrowedToPackaged(code: string): Packaged | null {
  return isSyncPlayErrorCode(code) ? code : null;
}

/**
 * The era pin, typed against the PACKAGED surface (not the direct import —
 * that asymmetry is the point: if the re-export breaks, these 20 literals
 * have no type to satisfy and typecheck reddens). Measured at contracts
 * `#v0.5.7` (`bedfe69b`): legacy 12 in `Messages::error` order, then the
 * dotted twins 8.
 */
const WIRE_PINNED = [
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
] as const satisfies readonly Packaged[];

describe('LW-081 — SyncPlayErrorCode re-export seam', () => {
  it('L1: the package-name surface is the contracts union itself', () => {
    // The compile-time equality is the assertion; this expect only makes
    // the binding used (noUnusedLocals) so the leg cannot be silently
    // pruned. A removal/rewire of the re-export fails BEFORE this line
    // ever runs, at `npm run typecheck`.
    expect(ROUND_TRIP).toBe(true);
    expect(WIRE_PINNED.length).toBe(20);
  });

  it('L2: the contracts runtime catalogue equals the 20-name era pin', () => {
    expect([...SYNCPLAY_ERROR_CODES].sort()).toEqual([...WIRE_PINNED].sort());
    expect(SYNCPLAY_ERROR_CODES.length).toBe(20);
  });

  it('L3: the committed dist d.ts ships the re-export and its carrier', () => {
    const messages = readFileSync(join(REPO_ROOT, 'dist', 'messages.d.ts'), 'utf8');
    const index = readFileSync(join(REPO_ROOT, 'dist', 'index.d.ts'), 'utf8');
    expect(messages).toMatch(
      /export type \{ SyncPlayErrorCode \} from ["']@phlix\/contracts["'];/,
    );
    // Carrier pin rotated by S-sp-018 (finding syncplay-036): the dts emit now
    // lands NodeNext-safe relative specifiers — `export * from './messages.ts'`
    // (rewriteRelativeImportExtensions in tsconfig.build.json) — not the old
    // extensionless `./messages`. The pin's INTENT is unchanged: index.d.ts must
    // still star-export messages, so the contracts re-export reaches consumers
    // through the package entry. The `.ts` spelling resolves under node16/nodenext
    // (verified against the real dist in the DTS_NODE16_SAFE leg below); the
    // extensionless one did NOT (TS2835 dropped the whole re-export graph).
    expect(index).toContain("export * from './messages.ts';");
  });

  it('DTS_NODE16_SAFE: every shipped d.ts relative specifier carries an extension (syncplay-036)', () => {
    // The node16/nodenext acceptance criterion for the surface-diet dts tweak,
    // pinned mechanically so a rebuild that regresses to extensionless
    // relative imports reddens HERE (the same seam L3 already reads dist text
    // for). A relative specifier in a shipped declaration must end in a real
    // extension; `./messages` (no extension) is TS2835 under node16/nodenext
    // with skipLibCheck off, and TS drops the star re-export graph with it.
    const DIST = join(REPO_ROOT, 'dist');
    const dtsNames = ['index.d.ts', 'messages.d.ts', 'framing.d.ts', 'time-sync.d.ts', 'client.d.ts'];
    let sawRelative = 0;
    for (const name of dtsNames) {
      const text = readFileSync(join(DIST, name), 'utf8');
      // Every `from './…'` / `from "../…"` clause in the declaration files.
      for (const m of text.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
        const spec = m[1]!;
        sawRelative += 1;
        expect(
          /\.(ts|js|mjs|cjs)$/.test(spec),
          `${name}: relative specifier ${JSON.stringify(spec)} has no resolvable extension (node16/nodenext TS2835)`,
        ).toBe(true);
      }
    }
    // Parser-alive guard (the dialectSsot zero-capture law): a regex that
    // stopped matching must not report success on an empty set.
    expect(sawRelative).toBeGreaterThanOrEqual(9);
  });

  it('L4: the runtime guard is built from the pinned catalogue and cannot drift', () => {
    // Compile-time narrowing pin, exercised so noUnusedLocals cannot prune
    // it: the true branch of `narrowedToPackaged` only compiles while the
    // guard narrows to (at most) the packaged union.
    expect(narrowedToPackaged('NOT_HOST')).toBe('NOT_HOST');
    expect(narrowedToPackaged('UNKNOWN')).toBeNull();
    // Single-source pin: the local mirror equals the contracts runtime
    // catalogue element-for-element — the list the union is declared from.
    expect([...ALL_SYNCPLAY_ERROR_CODES].sort()).toEqual(
      [...SYNCPLAY_ERROR_CODES].sort(),
    );
    expect(ALL_SYNCPLAY_ERROR_CODES.length).toBe(20);
    // Frozen catalogue, per the ALL_MESSAGE_TYPES posture.
    expect(Object.isFrozen(ALL_SYNCPLAY_ERROR_CODES)).toBe(true);
    // The guard accepts every pinned name…
    for (const code of WIRE_PINNED) {
      expect(isSyncPlayErrorCode(code)).toBe(true);
    }
    // …and rejects unknown input, including the client's 'UNKNOWN' fold
    // sentinel: the LW-081 law keeps it OUTSIDE the union, so the guard
    // must not launder it back in.
    expect(isSyncPlayErrorCode('UNKNOWN')).toBe(false);
    expect(isSyncPlayErrorCode('syncplay.unknown')).toBe(false);
    expect(isSyncPlayErrorCode('')).toBe(false);
    expect(isSyncPlayErrorCode('NOT_AUTHENTICATED ')).toBe(false);
  });

  it('L5: the committed dist ships the guard, and the bundle stays contracts-free', () => {
    const js = readFileSync(join(REPO_ROOT, 'dist', 'phlix-syncplay.js'), 'utf8');
    const dts = readFileSync(join(REPO_ROOT, 'dist', 'messages.d.ts'), 'utf8');
    // The guard is a real runtime function in the ES bundle — shipped under
    // its public name in the export list (vite minifies the declaration, so
    // the alias is the durable pin). An export that stayed type-only (never
    // built) would fail here, not at typecheck.
    expect(js).toMatch(/\bas isSyncPlayErrorCode\b/);
    expect(js).toMatch(/\bas ALL_SYNCPLAY_ERROR_CODES\b/);
    // The shipped .d.ts declares it AS a type predicate narrowing the union.
    expect(dts).toMatch(
      /export declare function isSyncPlayErrorCode\(code: string\): code is SyncPlayErrorCode;/,
    );
    // Runtime-bundle posture (phlix-syncplay-035): the guard reads the LOCAL
    // mirror — the ES bundle must not import @phlix/contracts at runtime.
    expect(js).not.toMatch(/@phlix\/contracts/);
  });
});
