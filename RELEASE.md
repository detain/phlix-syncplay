# Release runbook — @phlix/syncplay

dist/ is committed on purpose: consumers install the GitHub tag
(`github:detain/phlix-syncplay#vX.Y.Z`), and npm packs the committed bytes of
that checkout — exactly the manifest's `files: ["dist", "SPEC.md", "CHANGELOG.md"]`
(S-18), plus the three names npm always packs whatever `files` says:
`package.json`, `README.md` and `LICENSE`. No build happens on the consumer
side. The tag IS the artifact, so the ritual below is not optional. Verify the
enumeration, don't recite it: `npm pack --dry-run` (14 files at the 0.1.11 cut).

SPEC.md rides in the tarball but is not exports-map reachable — `exports`
publishes only `.` and `./package.json`, so nothing can `import` the spec
through the package entry points. That is intended: the tarball copy is
provenance for whoever installed the tag, and the copy every doc and comment
cites is the one in the repo/tag checkout.

1. **Bump** `version` in `package.json` (semver; wire-visible changes force a
   minor at minimum — SPEC.md carries the normative law). Export-surface
   removal is minor+ too: deleting or renaming any public symbol — runtime
   export or type surface (`src/index.ts` re-exports, shipped `.d.ts` names) —
   forces a minor at minimum whether or not the wire moved, and the lawful path
   to removal is deprecate in one minor, remove in a later major. (v0.1.11
   removed `TIME_SYNC_PROTOCOL_VERSION` on a patch bump under the old
   wire-visible-only reading; CHANGELOG records that precedent — this rule
   closes the gap so tag-pinning consumers get notice before a symbol goes.)
2. **CHANGELOG fold**: rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`
   and open a fresh empty `[Unreleased]` section above it. Historical entries
   are verbatim — corrections land as NEW entries, never edits.
3. **Deterministic rebuild, twice**: `npm run build` →
   `find dist -type f | sort | xargs md5sum | md5sum` → build again → same
   aggregate. Both builds and the committed bytes must agree; if not, the
   build became non-deterministic — fix that before releasing. The aggregate is
   the md5 of the sorted per-file `md5sum` listing (run from the repo root so
   paths read `dist/...`); `find dist -type f ! -name '*.map' | sort | xargs md5sum | md5sum`
   is the non-map variant. Record the aggregate md5 (and which variant) in the
   release commit message, plus the all-files and non-map aggregates and the
   per-file `phlix-syncplay.js` / `.umd.cjs` md5s in the CHANGELOG release
   section (as the 0.1.9 entry does) — Unreleased entries do not carry hashes,
   since dist is rebuilt until the cut.
4. **Gates** (all green, in this order): `npm run lint`,
   `npm run typecheck`, `npm run test:run` (vitest runs serially; jest-style
   file-parallelism has bitten estate bundles before).
5. **Commit** `release: @phlix/syncplay vX.Y.Z — version bump X.(Y-1)→X.Y,
   CHANGELOG fold; committed dist byte-identical`, then
   `git tag -a vX.Y.Z -m "vX.Y.Z"` — annotated, always. Erratum on record:
   `v0.1.0` and `v0.1.2` are lightweight tags (`git cat-file -t` → `commit`),
   struck before the annotated rule bit; every other tag in the repo is
   annotated. Pushed tags are immovable estate history — do NOT retag them;
   the erratum is the correction.
6. **Push + verify**: `git push origin master` and
   `git push origin refs/tags/vX.Y.Z` (plain single-refname tag push; never
   `--tags`), then `git ls-remote --tags origin | grep vX.Y.Z` to confirm the
   tag object and its peel.
   Manifest note: `peerDependencies` (`@phlix/contracts: "*"`) is REQUIRED, not
   optional — `dist/messages.d.ts` re-exports the `SyncPlayErrorCode` type from it, so
   type-checking consumers must carry their own contracts pin; `peerDependenciesMeta` is
   deliberately absent and `test/packageManifest.test.ts` pins that posture. Together with
   the absence of `engines` this is by design — see README "Install".
   `files: ["dist", "SPEC.md", "CHANGELOG.md"]` (S-18: the normative spec and the changelog
   ship next to the build output) keeps the manifest independent of the build; verify with
   `npm pack --dry-run`.
7. **Consumer cascade**: ui re-pins, then mobile/tizen/windows rotate their
   contract pins per each repo's era-test law; server/hub rotate the
   `@phlix/contracts`-embedded fixtures only if error codes moved. The README
   install example in THIS repo must carry the NEW tag (tripwired in
   `test/specDocLaw.test.ts`).

## v0.2 surface diet — the ratified deprecate-then-remove sequence (S-sp-018, findings syncplay-019/-036/-052)

The step-1 rule (deprecate in one minor, remove in a later major) is the law
this section executes. Owner ruling on record: RULINGS `go` 2026-12-28 ("bulk
go per launcher recommendation, build-out preference"), which ratifies the
launcher's recommendation — **deprecate now on the next minor (0.2.0), remove
on the next major (1.0.0)** — rather than a same-cut removal. Under 0.x semver
(semver §4) 0.2.0 is the minor that may carry the *marks*; the *removals* are
major-bound. The version stays `0.1.11` in the manifest until a release cut
bumps it (step 1); the marks below ship in that cut.

**The retire roster (marked `@deprecated` / `@internal` in this wave; removal
is the 1.0.0 job):**

- `src/framing.ts` — `encodeMessage`, `decodeMessage`, `isCanonicalFrame`,
  `NowFn`. Zero estate importers re-verified at execution; `serializeMessage`
  is **KEPT taken** (ui `api/syncplay.ts:22`, tizen `useSyncPlayStore.ts:135`
  both import it). The sanctioned encode/decode paths run inside
  `SyncPlayClient`; the functions stay — only the standalone exports retire.
- `src/time-sync.ts` — the tuning-constant set (`OFFSET_SAMPLE_COUNT`,
  `MAX_ACCEPTABLE_RTT`, `STABILITY_VARIANCE_THRESHOLD`,
  `DRIFT_CORRECTION_FACTOR`, `DRIFT_RATE_MIN`, `DRIFT_RATE_MAX`), `OffsetSample`
  (`@internal` — a private-field record no public method returns), and
  `timePingAllowed` (redundant as public surface: `pingTime()` and
  `startPinger` apply the §10.1 law internally). `startPinger`,
  `PING_INTERVAL_MS` and `PingerHandle` are **KEPT taken** (ui + tizen import
  the trio; syncplay-019's "mobile keeps its own setInterval" premise is stale
  for the estate's TS consumers). The `TimeSync` **class export stays** —
  `getTimeSync()` returns it, so the declaration graph needs the name.
- `src/messages.ts` — `PlaybackQueuePayload.member_id` (`@deprecated`,
  syncplay-052): no producer in this library writes it (`sendQueue` ships
  `group_id` + `queue`), the `:8097` server ignores the claim and stamps the
  authenticated actor (S289), and both live BROADCAST shapes omit the key.
  Type-only; the wire is untouched.
- `src/client.ts` — the client VERBS (`sendQueue`, `transferHost`, `listGroups`,
  `isSyncReady`, `adoptServerIdentity`) are **out of this diet's scope**: they
  are runtime surface (methods on the shipped class, not exports), and a
  type-surface diet cannot remove a method without changing runtime shape —
  the NOTE-gate boundary this step must not cross. `transferHost` additionally
  has a real taker since S-sp-019 (mobile `SyncPlayTransport.ts:313`);
  `adoptServerIdentity` is the documented enforcement half of the §9.2
  identity seam (README + SPEC cite it as the consumer's call).
- `*Payload` interfaces — **all KEPT**: `test/payloadTie.test.ts` leg 1 reddens
  if an exported `*Payload` stops being tied to a dispatch map, and every one
  of them is tied (S-sp-012 made them load-bearing compile-time contracts).
  syncplay-019's "zero takers" census predates that tie.
- contracts REQUIRED-peer branch-(a) re-look — **stands**: the
  `SyncPlayErrorCode` re-export is kept, the peer stays required (see
  package.json `//peerDependencies` for the diet-window re-verification).

**NodeNext d.ts fix (syncplay-036)**: `dist/*.d.ts` relative specifiers now
carry an extension (`./messages.ts`), emitted via
`rewriteRelativeImportExtensions` in `tsconfig.build.json` — the third `build`
command, not vite (the seat names `vite.config.ts`; disclosed drift, see the
pointer comment there). Verified against the real dist: the old extensionless
form is TS2835-red under `moduleResolution: nodenext` (the whole star re-export
graph drops); the new form is green, and the bundler-era estate consumers
(all vite) resolve it unchanged. Pinned by `test/errorCodeUnion.test.ts`
DTS_NODE16_SAFE.

**Per-consumer pin impact at the 0.2.0 cut (the NOTE: contract census):**

- `phlix-ui` — imports `SyncPlayClient`, `serializeMessage`, `startPinger`,
  `PING_INTERVAL_MS`, `PingerHandle`: ALL kept-taken. Zero import-site change;
  re-pin is a version rotation only. (Its vendored web bundle carries the
  older era per syncplay-021 until S-sp-020's tolerance retires.)
- `phlix-tizen-client` — same import set as ui: zero import-site change.
- `phlix-mobile-client` — imports `SYNCPLAY_MESSAGE_TYPES`, `PROTOCOL_VERSION`,
  `SyncPlayClient`, `SyncPlayClientOptions`, `PlaybackState`,
  `PlaybackSyncNudge`, `SyncPlayGroup`, `PlaybackQueueItem`, `TimeSyncStatus`:
  all KEPT (models/enums/options, not diet candidates). Zero import-site
  change.
- `phlix-windows-client` — no direct `@phlix/syncplay` import (it hand-rolls a
  flat reader per SPEC §4's divergence note); nothing to audit.
- `phlix-console-client`, `phlix-roku-client` — PHP / BrightScript ports that
  cite the SPEC, never this package's types; zero cascade.
- `phlix-server` `:8097` / `phlix-hub` `:8804` — wire untouched (runtime shapes
  unchanged; the `member_id` retirement is type-side only and the server never
  read the claim). No fixture rotation: error codes did not move.

**The 1.0.0 removal cut** deletes exactly the marked set above, rotates
`test/dist.test.ts` REPRESENTATIVE if a named export goes (none of the marked
names are in it except via the star surface), and rotates README's
"Lower-level pieces" enumeration (it names `encodeMessage`, `decodeMessage`,
`timePingAllowed` — the removal commit must drop those lines with the marks,
same-cut doc law). Until then the marks are the notice tag-pinning consumers
get, which is what step 1 exists to guarantee.
