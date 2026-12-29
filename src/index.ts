/**
 * index.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */

/**
 * @phlix/syncplay — the single shared, canonical implementation of the Phlix
 * SyncPlay wire protocol + NTP time-sync for JS clients (mobile, windows,
 * tizen). Framework-agnostic; transport and clock are injected.
 *
 * The server (`phlix-server` `src/Session/SyncPlay/*`) is the source of truth;
 * see SPEC.md for the full wire-protocol documentation.
 */

// The `.ts` extensions are load-bearing for the declaration emit
// (tsconfig.build.json `rewriteRelativeImportExtensions`, S-sp-018 /
// syncplay-036): with them, every relative specifier in `dist/*.d.ts` carries
// an explicit extension (`./messages.ts`), which a node16/nodenext reader
// resolves — the old extensionless `./messages` was TS2835 there and dropped
// the whole re-export graph. Verified green against the real dist.
export * from './messages.ts';
export * from './framing.ts';
export * from './time-sync.ts';
export * from './client.ts';
