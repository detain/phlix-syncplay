/**
 * S-sp-012 (finding syncplay-010) — the payload-type tie guard.
 *
 * The finding convicted a split between the catalogue and the code: every
 * exported `*Payload` interface in `src/messages.ts` documented a wire shape,
 * while `src/client.ts` sent `Record<string, unknown>` bodies and read inbound
 * frames through `msg as Partial<X>` casts that named a type BEFORE any guard
 * had run. Nothing mechanical compared the two, so a renamed field, a dropped
 * required key or a payload type that stopped being used anywhere stayed
 * green.
 *
 * The cure has three legs, and this file pins all three:
 *  - `SyncPlayOutboundPayloadByType` is the payload `dispatch` accepts per
 *    message type (the senders are annotated with the same interfaces);
 *  - `SyncPlayInboundPayloadByType` is the payload each `handleIncoming` arm
 *    reconstructs, read through the `fields<P>` key-whitelist view;
 *  - the cast-laundering form is gone from the client.
 *
 * Legs (all source-parsing, all always-on — no sibling checkout needed):
 *  1. every exported `*Payload` interface in `messages.ts` is named by at least
 *     one dispatch map (the grep proof, made mechanical: an interface that
 *     stops being tied to a sender or an arm reddens here);
 *  2. the outbound map's key set == the set of types the client actually
 *     dispatches, BOTH directions — a sender that starts using an untied type,
 *     or a map key that no sender reaches, is red (a map that rots into
 *     decoration is exactly the failure this step exists to prevent);
 *  3. every inbound map key has a `case` arm in `handleIncoming` — a handler
 *     renamed or removed leaves its typed arm pointing at nothing;
 *  4. no `msg as Partial<` cast survives in `src/client.ts` (the convicted
 *     shape itself), and every inbound map VALUE is referenced in client code;
 *  5. parser self-tests on synthetic fixtures — a regex that stopped matching
 *     must fail LOUD, never report two empty sets as equal (the
 *     `dialectSsot.test.ts` zero-capture law).
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MESSAGES_SRC = readFileSync(
  fileURLToPath(new URL('../src/messages.ts', import.meta.url)),
  'utf8',
);
const CLIENT_SRC = readFileSync(
  fileURLToPath(new URL('../src/client.ts', import.meta.url)),
  'utf8',
);
const CLIENT_CODE = stripComments(CLIENT_SRC);
const MESSAGES_CODE = stripComments(MESSAGES_SRC);

/**
 * Drop block comments and line comments so a prose mention of a type name can
 * never satisfy a code pin. The `[^:]` guard leaves `https://`-style colons
 * alone (none exist in these two files, but the parser is shared by legs).
 */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** The body of one exported dispatch map, from its declaration to its close. */
function mapBody(src: string, mapName: string, haystackLabel = 'src/messages.ts'): string {
  const start = src.indexOf(`export type ${mapName} = {`);
  expect(start, `${mapName} must be declared in ${haystackLabel}`).toBeGreaterThan(-1);
  const end = src.indexOf('\n};', start);
  expect(end, `${mapName} must close in ${haystackLabel}`).toBeGreaterThan(start);
  return src.slice(start, end);
}

/** `[SYNCPLAY_MESSAGE_TYPES.X]: Value;` entries of a map body. */
function mapEntries(body: string): Array<{ key: string; value: string }> {
  const entries: Array<{ key: string; value: string }> = [];
  for (const line of body.split('\n')) {
    const m = line.match(/^\s*\[SYNCPLAY_MESSAGE_TYPES\.(\w+)\]\s*:\s*(.+);$/);
    if (m !== null) {
      entries.push({ key: m[1] as string, value: (m[2] as string).trim() });
    }
  }
  return entries;
}

/** The payload INTERFACE names a map value list carries (generics stripped). */
function valueInterfaceNames(entries: Array<{ value: string }>): string[] {
  const names: string[] = [];
  for (const { value } of entries) {
    const m = value.match(/^(\w+)$/);
    if (m !== null) {
      names.push(m[1] as string);
    }
  }
  return names;
}

/** Every exported `*Payload` interface/type declared in messages.ts. */
function declaredPayloadInterfaces(src: string): string[] {
  const names: string[] = [];
  for (const line of src.split('\n')) {
    const m = line.match(/^export (?:interface|type) (\w*Payload)\b/);
    if (m !== null) {
      names.push(m[1] as string);
    }
  }
  return names;
}

const OUTBOUND = mapEntries(mapBody(MESSAGES_CODE, 'SyncPlayOutboundPayloadByType'));
const INBOUND = mapEntries(mapBody(MESSAGES_CODE, 'SyncPlayInboundPayloadByType'));

describe('S-sp-012 leg 1 — every exported *Payload interface is tied to a dispatch map', () => {
  it('the catalogue is non-empty on both sides (parser alive)', () => {
    expect(OUTBOUND.length).toBeGreaterThan(10);
    expect(INBOUND.length).toBeGreaterThan(5);
    expect(declaredPayloadInterfaces(MESSAGES_CODE).length).toBeGreaterThan(15);
  });

  it('no exported *Payload interface is left out of both maps', () => {
    const tied = new Set([...valueInterfaceNames(OUTBOUND), ...valueInterfaceNames(INBOUND)]);
    const orphans = declaredPayloadInterfaces(MESSAGES_CODE).filter((n) => !tied.has(n));
    expect(orphans, `payload interfaces with no dispatch tie: ${orphans.join(', ')}`).toEqual([]);
  });

  it('every map value names a payload interface that is actually declared', () => {
    const declared = new Set(declaredPayloadInterfaces(MESSAGES_CODE));
    // The two bare-request entries spell `Record<string, never>` — the honest
    // "envelope only" shape, not an interface, and it is filtered out by the
    // identifier-only reader above.
    const undeclared = [...valueInterfaceNames(OUTBOUND), ...valueInterfaceNames(INBOUND)].filter(
      (n) => !declared.has(n),
    );
    expect(undeclared, `map values with no declaration: ${undeclared.join(', ')}`).toEqual([]);
  });
});

describe('S-sp-012 leg 2 — the outbound map == the types the client dispatches', () => {
  it('every dispatch call site rides a tied type', () => {
    const callSites = [
      ...CLIENT_CODE.matchAll(/this\.dispatch\(\s*SYNCPLAY_MESSAGE_TYPES\.(\w+)/g),
    ].map((m) => m[1] as string);
    expect(callSites.length).toBeGreaterThan(10);
    const tied = new Set(OUTBOUND.map((e) => e.key));
    const untied = callSites.filter((k) => !tied.has(k));
    expect(untied, `dispatched types with no payload tie: ${untied.join(', ')}`).toEqual([]);
  });

  it('every tied type is dispatched by some sender (no decorative key)', () => {
    const callSites = new Set(
      [...CLIENT_CODE.matchAll(/this\.dispatch\(\s*SYNCPLAY_MESSAGE_TYPES\.(\w+)/g)].map(
        (m) => m[1] as string,
      ),
    );
    const unused = OUTBOUND.map((e) => e.key).filter((k) => !callSites.has(k));
    expect(unused, `outbound map keys no sender reaches: ${unused.join(', ')}`).toEqual([]);
  });

  it('the sender payload locals are annotated with their map interface', () => {
    // Each outbound entry whose value is an interface must appear in client.ts
    // as a typed local (`const payload: X = {`), not only in the map.
    const missing = valueInterfaceNames(OUTBOUND).filter(
      (n) => !new RegExp(`:\\s*${n}\\s*=`).test(CLIENT_CODE),
    );
    expect(missing, `outbound interfaces with no typed sender local: ${missing.join(', ')}`).toEqual(
      [],
    );
  });
});

describe('S-sp-012 leg 3 — every inbound tied type has a routing arm', () => {
  it('handleIncoming carries a case arm for each inbound map key', () => {
    const arms = new Set(
      [...CLIENT_CODE.matchAll(/case SYNCPLAY_MESSAGE_TYPES\.(\w+):/g)].map((m) => m[1] as string),
    );
    expect(arms.size).toBeGreaterThan(10);
    const unrouted = INBOUND.map((e) => e.key).filter((k) => !arms.has(k));
    expect(unrouted, `inbound types with no case arm: ${unrouted.join(', ')}`).toEqual([]);
  });
});

describe('S-sp-012 leg 4 — the cast-laundering shape is gone, and the reads are typed', () => {
  it('no `msg as Partial<` cast survives in src/client.ts', () => {
    expect(CLIENT_CODE).not.toMatch(/msg\s+as\s+Partial</);
  });

  it('no dispatch parameter is a bare Record<string, unknown>', () => {
    expect(CLIENT_CODE).not.toMatch(
      /private dispatch\((?:[^)]*?)payload: Record<string, unknown>/,
    );
  });

  it('each inbound interface is read by a `fields<X>` view in client code', () => {
    const missing = valueInterfaceNames(INBOUND).filter(
      (n) => !new RegExp(`fields<${n}>`).test(CLIENT_CODE),
    );
    // GroupStatePayload is the fold's own shape: it is tied by the validated
    // `const payload: GroupStatePayload` local the fold builds AFTER its
    // object gate, not by a field view.
    const byLocal = missing.filter(
      (n) => !new RegExp(`:\\s*${n}\\s*=`).test(CLIENT_CODE),
    );
    expect(byLocal, `inbound interfaces no arm reads through a type: ${byLocal.join(', ')}`).toEqual(
      [],
    );
  });
});

describe('S-sp-012 leg 5 — parser self-tests (a dead regex must fail loud)', () => {
  const FIXTURE = `
export type SyncPlayOutboundPayloadByType = {
  [SYNCPLAY_MESSAGE_TYPES.CHAT]: ChatPayload;
  [SYNCPLAY_MESSAGE_TYPES.TIME_SYNC]: Record<string, never>;
};
export interface ChatPayload { message: string }
class C {
  m(): void {
    this.dispatch(SYNCPLAY_MESSAGE_TYPES.CHAT, {});
    switch (x) { case SYNCPLAY_MESSAGE_TYPES.CHAT: break; }
    const p: ChatPayload = {};
    const v = SyncPlayClient.fields<ChatPayload>(msg);
  }
}
`;
  const fixtureMap = mapBody(FIXTURE, 'SyncPlayOutboundPayloadByType', 'fixture');

  it('the map reader captures keyed entries and skips the generic spelling', () => {
    const entries = mapEntries(fixtureMap);
    expect(entries).toEqual([
      { key: 'CHAT', value: 'ChatPayload' },
      { key: 'TIME_SYNC', value: 'Record<string, never>' },
    ]);
    expect(valueInterfaceNames(entries)).toEqual(['ChatPayload']);
  });

  it('the catalogue reader finds the declared interface', () => {
    expect(declaredPayloadInterfaces(stripComments(FIXTURE))).toEqual(['ChatPayload']);
  });

  it('the call-site, case-arm, local-annotation and field-view readers all match', () => {
    const code = stripComments(FIXTURE);
    expect([...code.matchAll(/this\.dispatch\(\s*SYNCPLAY_MESSAGE_TYPES\.(\w+)/g)].map((m) => m[1])).toEqual([
      'CHAT',
    ]);
    expect([...code.matchAll(/case SYNCPLAY_MESSAGE_TYPES\.(\w+):/g)].map((m) => m[1])).toEqual([
      'CHAT',
    ]);
    expect(/:\s*ChatPayload\s*=/.test(code)).toBe(true);
    expect(/fields<ChatPayload>/.test(code)).toBe(true);
  });

  it('the comment stripper really removes prose mentions', () => {
    const withProse = `/** See ChatPayload here. */\n// and ChatPayload here\nconst x = 1; type ChatPayload = never;`;
    expect(stripComments(withProse)).not.toContain('See ChatPayload');
    expect(stripComments(withProse)).not.toContain('and ChatPayload');
    // The declaration survives — only prose goes.
    expect(stripComments(withProse)).toContain('type ChatPayload');
  });
});
