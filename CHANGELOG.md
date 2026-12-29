# Changelog

All notable changes to `@phlix/syncplay` are documented here. This project
adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

- S-sp-018 (phlix-syncplay::S-sp-018, findings syncplay-019/-036/-052): v0.2
  surface diet, deprecate leg — the zero-taker export set carries
  `@deprecated`/`@internal` marks per the ratified sequence (RELEASE.md
  "v0.2 surface diet"): framing standalone primitives (`encodeMessage`,
  `decodeMessage`, `isCanonicalFrame`, `NowFn`), the `TimeSync` tuning-constant
  set (`OFFSET_SAMPLE_COUNT`, `MAX_ACCEPTABLE_RTT`, `STABILITY_VARIANCE_THRESHOLD`,
  `DRIFT_CORRECTION_FACTOR`, `DRIFT_RATE_MIN`, `DRIFT_RATE_MAX`), `OffsetSample`
  and the `timePingAllowed` predicate; plus the vestigial
  `PlaybackQueuePayload.member_id` field mark (the lib ships `group_id`+`queue`;
  the server stamps the actor — S289). Removal is the 1.0.0 major's job; the
  marks are the notice. Taken exports stay taken and the census was
  re-verified at execution: `serializeMessage`, `startPinger`,
  `PING_INTERVAL_MS`, `PingerHandle` (ui + tizen import them), the `TimeSync`
  class (returned by `getTimeSync()`), every `*Payload` interface
  (`test/payloadTie.test.ts` ties them) and the client verbs (runtime surface —
  out of a type-surface diet's scope; `transferHost` has a real taker since
  S-sp-019). The contracts REQUIRED-peer branch-(a) posture STANDS through the
  diet. NodeNext d.ts fix (syncplay-036): `dist/*.d.ts` relative specifiers now
  end in resolvable extensions via `rewriteRelativeImportExtensions` in
  `tsconfig.build.json` (the seat names `vite.config.ts` — disclosed drift; the
  dts emit is the `tsc` leg of `build`, not vite), pinned mechanically by
  `test/errorCodeUnion.test.ts` DTS_NODE16_SAFE and its L3 carrier pin rotated
  to the `./messages.ts` spelling. No wire change; runtime bundle exports
  unchanged; version stays 0.1.11 until the release cut bumps it.

## [0.1.11] - 2026-12-16

Release-integrity cut: folds the post-v0.1.10 range. The walk
`git log --format='%s%b' v0.1.10..HEAD | grep -oE 'S-syncplay-[0-9]+' | sort -u` carries
six distinct `S-syncplay-*` tokens (02, 035, 28, 30, 37, 39), of which exactly one is
campaign substance: S-syncplay-28, the dead `TIME_SYNC_PROTOCOL_VERSION` export removal
(e6e1c3f), whose row was banked in `[Unreleased]` at the v0.1.10 cut precisely to ride
this one. The 02 tokens are the release-chain stamp riding the three fold-currency fixes
to the v0.1.10 entry's own text (f71bc35, a43a546, c11e3c2 — the heading-math errata,
already embodied in the [0.1.10] section above); 30, 035, 37 and 39 are body/subject
cross-references inside those and other range commits (the docblock-restamp precedent and
lock-reconciliation law citations named by 82fe7dd and 82ee50a, and the row names carried
by f71bc35) — no new steps. Hygiene and dependency rows in range: the contracts devDep
pin `#v0.5.8` -> `#v0.5.9` (82fe7dd, dep-wave-1216), the lock-only dev-chain audit refresh
cross-spawn 7.1.2 / minimatch 11.0.10 (82ee50a), the full-history CI checkout restoring
the SPEC stamp tripwire's intended semantics (d29a014), the foreign lock refresh
"updated libs" (a480f25) and a test-only literal spelling fix (97ac96c). No wire change;
error-code registry untouched; SPEC unchanged. Semver note: S-syncplay-28 is a
semver-visible public-API removal shipping on a patch bump because it is not wire-visible
(RELEASE.md's minor floor rules wire-visible changes; the removed symbol was re-proven
zero-consumer at execution estate-wide before deletion, and `framing.PROTOCOL_VERSION`
remains the sole emit/compare authority). Packaging: `dist/` is untouched by this cut —
the committed bytes are the lock-reproducible build landed at 82fe7dd; the build x2 at
this cut re-derives them exactly (determinism). Dual-recipe dist aggregates at this cut
(determinism x2, equal to committed): all-files `454a6326d4ac12f7e47b0a11eb55f1d3`,
non-map `9d115d099e03f84b04071fbc08279799`; `phlix-syncplay.js`
`966e5d953c5fb0b2e8ca6baf9673f124`, `.umd.cjs` `2610a1ce5dc7a1a7342993ba5d4e058b`. CI
seat: `actions/setup-node` v7.1.0 -> v7.2.0 (`949feb2…` -> estate canon `8fccf15…`)
folds into this commit from the dep-wave-1216 seat census. README install example
re-anchored to this tag; its contracts line was already current at `#v0.5.9`.

Changes:

- S-syncplay-28: API trim — removed the dead public export
  `TIME_SYNC_PROTOCOL_VERSION` from `src/time-sync.ts` (plus its docblock, the
  `test/time-sync.test.ts` import/assertion pinning it to its own literal, and the
  README public-API enumeration naming it — disclosed rider, not in the step's Files
  list): a second
  authority for the wire version with zero estate consumers, re-proven at execution
  across phlix-server/hub/ui/tizen/windows/mobile/console/roku. No behavior change;
  `framing.PROTOCOL_VERSION` remains the sole emit/compare authority. Semver-visible
  public-API removal riding the NEXT release cut — the `v0.1.10` tag is published and
  IMMOVABLE (its own entry names the 'IDs 01-44 minus the 28 gap'), so this row
  intentionally post-dates the tag.
- Dependency upgrade: devDependency `@phlix/contracts` pin `#v0.5.8` -> `#v0.5.9`
  (82fe7dd; tag object `89c42b5d`, peel `a7ec45cc`, ls-remote-verified — the union
  byte-identical across the bump, errorCodeUnion L1/L2/L3 measure the 20-name set
  unchanged), with the accompanying dev-chain audit refresh (82ee50a, lock-only).
- CI: `actions/checkout` full-history fetch restoring the SPEC stamp tripwire
  (d29a014); `actions/setup-node` seat raised to v7.2.0 canon `8fccf15…` in this cut.

## [0.1.10] - 2026-11-28

Release-integrity cut: folds the whole post-v0.1.9 campaign — the walk
`git log --format='%s%b' v0.1.9..HEAD | grep -oE 'S-syncplay-[0-9]+' | sort -u` carries
43 distinct `S-syncplay-*` tokens (IDs 01-44 minus the 28 gap); excluding this cut's own
02 stamp — the [S-syncplay-02] stamp rides the release-chain commit subjects, not a
campaign step — that leaves 42 campaign steps: the
32 IDs named below are exactly the steps that carry a row, banked or errata, and the ten
that banked none (06, 10, 13, 19, 26, 31, 33, 34, 36, 42) were spec-doc/test/comment-only
passes — plus the three SPY-era rows folded from Unreleased below, including one
DISCLOSED BEHAVIOR CHANGE (`memberName` default 'User' -> 'Host', owner ruling
2026-11-13) and the sync-readiness `server_time` gate on the outbound playback
senders. No new wire vocabulary; error-code registry untouched. Packaging:
installed trees now carry the normative `SPEC.md` and this `CHANGELOG.md` next to
`dist/` (S-18). README install example re-anchored to this tag and the current
contracts pin; the `dist/` aggregates below are recorded from the committed
bytes, which this cut leaves untouched (no src/dist change; build x2 reproduces
them). Dual-recipe dist aggregates at this cut (determinism x2, equal to
committed): all-files `a34d4f13a236d5513314bfb29eb59401`, non-map
`2728b9786a60e9609e4d1ebdea70a301`; `phlix-syncplay.js` `ae55d192d46a07be16f3e4902eebaa8d`,
`.umd.cjs` `dc146a14195cc04bd15dbfd9895ac20e`.

Changes:

- Dependency upgrade: eslint 10.15 + @eslint/js 10.x, @types/node 26, vite 8.3.8, vitest + coverage-v8 5.1, typescript-eslint 8.72.2; CI actions bumped (checkout v7.0.1, setup-node v7.1.0). TypeScript stays 6.0.3: typescript-eslint 8.72 peers `typescript <6.1.0`, so TS 7 is not yet usable. dist/ rebuilt with the new vite (no API change). Dev-toolchain only; nothing runtime changes.
- SPY-S13: `memberName` default changed from `'User'` to `'Host'` (behaviour change;
  owner ruling 2026-11-13) in code, README and docblock; matches the server's
  `createGroup` default, and the server join-frame fallback is aligned too.
- Docs/docblock minors: seekThrottleMs range, `@throws TypeError` on position
  senders, docblock rewraps, README password_hash wording.

- S-syncplay-01: NTP offset sign ruling (phlix-syncplay-001/-016). `TimeSync.addSample`
  per-sample offset is now classical NTP theta: `offset = t2 - t1 - trunc(rtt / 2)` (was
  `+ trunc(rtt / 2)`, a sign inversion that led the true skew by a full round-trip). SPEC
  §5 pseudocode + dated ruling paragraph updated; the 'add offset to local time -> server
  time' LAW is unchanged - the fixed formula is what makes it true. Wire untouched (the
  offset never crosses the wire); the phlix-server twin flip is routed to that repo's wave.
- S-syncplay-03 (phlix-syncplay-003, High): new client option `onIdentityMismatch(memberId,
  serverYourId)` fires per accepted `group_state` whose server-stamped `your_id`
  contradicts the client identity, and `SyncPlayClient.adoptServerIdentity(serverYourId)`
  promotes the SPEC §9.2 hub-relay adoption path from rebuild-the-client workaround to a
  first-class, consumer-driven seam. The library still NEVER self-adopts. +8 pins,
  mutation-proven.
- S-syncplay-04 (phlix-syncplay-004, High): new public pacing seam `startPinger({schedule,
  cancel, ping, now, intervalMs?})` + pure predicate `timePingAllowed(outstanding, nowMs)`
  (the §10.1 single-flight law, now called by `pingTime()` itself - client dispatch
  byte-for-byte unchanged) + `PING_INTERVAL_MS = 30000` and the scheduler option types.
  The library still owns no socket and no periodic timers. +14 tests.
- S-syncplay-07 (phlix-syncplay-007): honest raw-frame typing - exported `WireEnvelope`
  (receiver-side: optional `protocol_version`/`timestamp`) split from producer-side
  `BaseMessage` (required stamp); `RawMessage = WireEnvelope & Record<string, unknown>`;
  new exported `isCanonicalFrame()` predicate. CONSUMER-VISIBLE via the shipped .d.ts: a
  reader that consumed `msg.protocol_version` as a plain `number` must now arm for
  `undefined` (zero estate consumers do today, verified).
- S-syncplay-08 (phlix-syncplay-008): the group handed out by `getGroup()` / `onState` is
  `Object.freeze`d at every store site - consumer writes can no longer corrupt the client's
  internal model or the member-leave diff baseline. Shallow by law: `queue[].media_info`
  passes through unfrozen (documented island); TypeScript types stay mutable (runtime
  enforcement).
- S-syncplay-14 (phlix-syncplay-017): dedicated `onNudge(memberId, nudge)` option for the
  S446 directed rate-policy, fired only on `:8097` unicast `playback_sync` frames carrying
  a `nudge` object; the existing 5th positional `onPlaybackSync` argument is unchanged
  (additive, BREAKING-free).
- S-syncplay-15 (phlix-syncplay-018/-023), BREAKING-ADJACENT behavior (no wire-code
  change): `sendPlay`/`sendPause`/`sendSeek`/`reportPosition` now OMIT `server_time`
  entirely until the first TIME_PONG sample is accepted (new public `isSyncReady()`);
  absence is legal per SPEC §4.2 echo law. Unsynced frames previously anchored the room to
  an unverified raw local stamp. Additionally `TimeSync.getAdjustedPosition()` clamps
  negative elapsed to 0 BEFORE drift: a future-landing `serverTime` holds the commanded
  position instead of rewinding the playhead. SPEC §5 'Sync-readiness' and
  'Negative-elapsed floor' MUSTs added.
- S-syncplay-17 (phlix-syncplay-020): after a voluntary `leaveGroup()`, an in-flight
  `group_state` echo no longer re-adopts the room just left - intended-membership latch;
  while disarmed the frame is refused whole through the 'malformed' drop lane with zero
  state writes and no callbacks (SPEC §10.1).
- S-syncplay-23 (phlix-syncplay-028/-047): `time_pong`'s `server_time` (t2) passes the
  LW-050 plausibility window via `serverTimeOrNow` - a corrupt or seconds-scaled pong can
  no longer poison `getOffset()` by ~1e12 ms (out-of-window stamps ride the counted
  `onSyncDegraded` refusal with sample-purity); the `pingEpoch`/`connectionEpoch`
  generation check now also covers the pong ECHO arm.
- S-syncplay-24 (phlix-syncplay-029), Breaking-ish (garbage-frame behavior only):
  `group_state` frames OMITTING `members` are refused whole as 'malformed' (previously one
  garbage frame folded an empty roster and fired `onMemberLeft` for every member). Both
  live producers always emit the key and SPEC §4 requires it, so no honest frame changes
  behavior; present-but-wrong-type keeps the ratified fold-to-empty law; refusal is pure.
- S-syncplay-25 (phlix-syncplay-030): monotonic-stamp replay guard on `group_state` folds
  (SPEC §10.1) - a same-room frame whose trusted envelope `timestamp` sits >2000 ms below
  the last adopted fold's watermark is refused whole with zero side effects; equal,
  within-tolerance and untrusted/absent stamps adopt; the watermark follows the clock in
  both directions and is scoped to the adopted room.
- S-syncplay-27 (phlix-syncplay-032): `handleGroupList` drops rows whose `id` is not a
  string instead of minting a joinable empty-id row; producer-supplied `''` ids still
  pass through verbatim (type-scoped law).
- S-syncplay-29 (phlix-syncplay-034): the receiver-side `protocol_version` gate now
  refuses explicit sub-1 stamps through the 'malformed' lane (floor identical to the
  server's SRV-46-era arm); an ABSENT `protocol_version` keeps falling through accepted
  (documented legacy Tizen/older-server shape). No new wire vocabulary.
- S-syncplay-30 (phlix-syncplay-035/-036/-060): package manifest - `@phlix/contracts` is
  now a REQUIRED `"*"` peer (`peerDependenciesMeta` optional flag deleted); the carrier
  comment names `dist/messages.d.ts` as the real type re-export site; the contracts
  devDep pin `#v0.5.8` is tripwired in `test/packageManifest.test.ts`. Install posture
  consequence (disclosed): neither package is on the public npm registry, so a bare
  github install of `@phlix/syncplay` whose tree lacks its own `@phlix/contracts` pin now
  fails at peer resolution with E404 - intended default-deny; every estate consumer tree
  already carries a contracts node.
- S-syncplay-37 (folded as a round-1 errata row - the step banked no row of its own): the
  `group_state` duration read becomes a duration-domain parse (`nonnegOrNull`): a forged
  negative `current_media_duration` folds to `null` instead of storing the sentinel that
  silently disarmed every duration > 0 ceiling law; zero stays honest; `finiteOrNull`
  retires with its sole caller moved. Commit `039830d` (client.test.ts fold pins + dist regen).
- S-syncplay-38 (phlix-syncplay-049, fuzz R-007): chat `onChat` `timestampMs` rides the
  shared sane-stamp gate (finite AND >=1000 AND LW-050 window, unit-normalized) instead of
  a finite-only gate - forged epoch-zero/negative/uptime-magnitude stamps deliver
  `undefined` and seconds-form stamps are promoted x1000 at decode; real epoch-ms
  producers pass through untouched.
- S-syncplay-39 (phlix-syncplay-050): the legacy `{type,data,timestamp}` unwrap in
  `decodeMessage` (`src/framing.ts`) copies envelope keys via `Object.defineProperty`
  (own, enumerable, writable, configurable) - never through `[[Set]]` - so a wire-supplied
  `__proto__` key (an OWN key after `JSON.parse`) can no longer trip the
  `Object.prototype.__proto__` SETTER that silently dropped the key and swapped the
  receiver's prototype; the planted key now rides as an own inert data property,
  byte-consistent with the canonical pass-through path. Wire bytes for legitimate frames
  unchanged (the lane's A/B harness decode-corpus fingerprint md5
  `623cb50582605469b1f0a986d6044a63` identical pre/post). Ships to consumers via the
  committed `dist` re-gen; three `test/messages.test.ts` unwrap pins. Commits `f04330c` +
  `e7c0815`.
- S-syncplay-41 (phlix-syncplay-052): `handleHostElect` no longer re-fires
  `onHostChanged` when a `host_elect` frame re-announces the already-cached host - a
  same-host replay is a whole no-op; genuine transitions (incl. roster-eviction and the
  ungrouped LW-047 exception) keep their fire.
- S-syncplay-44 (phlix-syncplay-059): new `SyncPlayClient.seekTo(toPosition)` convenience -
  PLAYBACK_SEEK with `from_position` read from the cached (frozen, S-08) group instead of
  forcing callers to carry their own origin; coalescing, the boolean law and the TypeError
  assert are exactly `sendSeek`'s; refuses rather than fabricate a bad origin.
- S-syncplay-18 (phlix-syncplay-021): packaging - the npm tarball now ships `SPEC.md` and
  `CHANGELOG.md` alongside `dist` (`files: ["dist"]` -> `["dist", "SPEC.md",
  "CHANGELOG.md"]`); previously installed trees carried no cited protocol authority.
  Additive; every dist entry retained. Cut law: v0.1.10 is the first tag that carries the
  S-18 files list and the e468ba8-era manifest (cut only at/after that commit).
- S-syncplay-05/-09/-11/-12/-16/-32/-43 (spec-doc + docblock truth pass, no behavior):
  SPEC §4/§5 same-instant law and §4.5 estimator-constants honesty; §5 rtt<0 both-axes
  restatement; §8.5 inbound package-size rows + caps table; §9.2 coordinate rotations with
  era-pinned stamps; drift described as window slope (the label said EMA); the deliberate
  no-`engines` posture documented in `package.json` (`//engines`) and the manifest test
  header; PHP call-site stamps in docblocks re-anchored to their real server/hub shas.
- S-syncplay-20: README docs-truth pass - the printed time-sync formula fixed to the
  shipped S-01 estimator, `SYNCPLAY_MESSAGE_TYPES` relabeled (name->string MAP, the 19
  frozen strings stay `ALL_MESSAGE_TYPES`), new error-code law note (branch on the wire
  `error_code`, never the English message; `SyncPlayErrorCode` 20 names measured at the
  #v0.5.7/#v0.5.8 pins), development-setup label on the install fence, and the SPEC §4
  UNIT LAW restated at point of use (everything ms unless named; `server_time` is the only
  MIXED field).
- Test-suite hardening riding the cut (no product change): seekCoalescing pins 17 -> 21 its
  (S-21), consolidatedGuards fake-timer advances (S-35), adversarial fuzz harness added
  (S-40, findings it mints ride as separate rows), S-22's review landed honest-zero (its
  commit 0c38e0e added test-only gap pins phlix-syncplay-026/-027; no consumer-visible row
  warranted). Full battery at this cut: 20 files / 620 tests, 0 failures / 0 errors.

## [0.1.9] - 2026-11-12

Release cut (SPY-S16): folds the SPY-S2..S15 fix campaign (SPY-S12 senders, S11 boundary
coercion, S7 epoch guard, S10 frozen type list, S13/S15 docs). No wire-shape change, no new
error codes. Dual-recipe dist aggregates at this cut (determinism x2): all-files
`872b96bb5a1cf95166c9e7ac6942cdd1`, non-map `15f5c7f4d89b8ab0559b9194320acf6e`;
`phlix-syncplay.js` `eead68d1cc994d60d714bcdf5a81ac7f`, `.umd.cjs` `cc7b5d4f2b667c5ea25e9e62e6df3ac1`.

Changes:

- SPY-S15: version-gate enforcement-window watch note added to `framing.ts` unwrap and
  the `client.ts` protocol_version mirror (cross-referenced; docblock only, no behavior change).
- SPY-S13: memberName default 'User' documented in docblock/README (alignment to 'Host' remains owner-gated).
- SPY-S12: `SyncPlayClient` gains `listGroups()`, `sendQueue(queue)` and
  `transferHost(newHostId)` senders over the existing SPEC §4.1/§4.2/§4.4
  wire codes (no new types); `seekThrottleMs` range and `@throws TypeError`
  position docblocks added (SPY-S11 minor).

- LW-081 (review `syncplay__crossfe` finding 12; lane w23-L1): `messages.ts`
  now re-exports the contracts wire union `SyncPlayErrorCode`
  (`@phlix/contracts#v0.5.7` `src/errors.ts`: legacy SCREAMING 12 ∪ dotted
  twins 8 = 20 names measured at the tag — the finding's "19" is the stale
  v0.5.3-era count, `queue_limit_exceeded` made it 20) as a pure TYPE
  re-export, so consumers type-switch on `error_code` while importing only
  this package. `ErrorPayload.error_code` and `SyncPlayClientOptions.onError`
  docblocks state the lineage; both fields STAY free-`string`
  (parse-don't-validate on an external wire; the client `'UNKNOWN'` fallback
  sentinel is deliberately outside the union). `@phlix/contracts` is a DEV
  dependency only (`github:detain/phlix-contracts#v0.5.7`, resolves to tag
  peel `bedfe69b`): the shipped artifact keeps its zero-runtime-dependency
  identity and the CI `npm audit --omit=dev` leg measures 0 vulnerabilities.
  New `test/errorCodeUnion.test.ts` (3 cases): L1 package-name ↔ direct
  contracts union equality, compile-time only — the self-reference resolves
  through the COMMITTED `dist/*.d.ts`, so a removed or never-rebuilt
  re-export reddens `npm run typecheck`; L2 runtime equality of the contracts
  catalogue `SYNCPLAY_ERROR_CODES` against the 20-name era pin (drift reddens
  both directions); L3 the committed `dist/messages.d.ts` ships the
  re-export and `dist/index.d.ts` keeps the `export * from './messages'`
  carrier. Runtime payload UNMOVED — `phlix-syncplay.js`
  `f7e19892844ef0a1397a381910a3cd41` / `.umd.cjs`
  `bfbdc58c60dcc6a8892eed2e3596e573` byte-identical (the re-export is erased
  at build). Declaration files and their source-maps moved, so both
  dual-recipe aggregates move — PERMANENT re-pin, determinism ×2 measured at
  this line: all-files `09bda2def591101a8c0327909cf75539` (was
  `637c69fc5333e5a9403c79e1a3eccd76`), non-map
  `b2a95718f9ac1f8cd5a4046690990f98` (was `9ee3a95234580770f21a7e3a4c15347a`).
  Battery 15f/434P+3skip → 16f/437P+3skip (strict 435P+2skip → 438P+2skip);
  +1 file / +3 cases, all attributed to this lane. Folded `w20-L6` banked
  rows re-attested already-cured at `c761ab77` (matching-quote parser
  `test/dialectSsot.test.ts:123-129`; mode-qualified probe prose :56-62) —
  zero new change. SPEC wire-era stamp (v0.1.6) held: no wire-semantics
  change, no new error codes.

## [0.1.8] - 2026-11-08

Release cut for the cascade gate (LW-068). The review→fix campaign since
v0.1.7 lands seven lanes on master: the SPEC-truth cure wave (`49f11c0`,
REVIEW-CHANGES Majors 1–2 + minors 3–6), the L10 hygiene wave (`3a52b2b`,
LW-021–026), w02-L10 (`9268b66`, LW-041–044), w11-L10 plus its fix-forward
(`930a0d4`/`dfa1fe8`, LW-045–050 — password-hash shape gate, terminal
`destroy()`, `protocol_version` value mirror, `server_time` trust bound,
coercion-safe refusal), the dialect-catalog drift guard (`fd1255c6`,
LW-082-d) and its coordinate-currency follow-through (`c761ab77`, LW-051).
Zero wire-semantics change across the whole range — no new frame types, no
new error codes — so the SPEC wire-era stamp (v0.1.6) is deliberately held.
Unlike v0.1.7's byte-identical-dist premise, the shipped bundle payload
moved four times inside this range (the `client.ts` guard waves, each
disclosed by its lane's rebuild row in the entries below); the final era is
`phlix-syncplay.js` `f7e19892844ef0a1397a381910a3cd41` / `.umd.cjs`
`bfbdc58c60dcc6a8892eed2e3596e573`. The version literal itself is not baked
into `dist/` (grep-proven at this commit), so `npm run build` here
re-proves the committed `dist/` byte-faithful ×2 with zero git-diff — no
dist-refresh commit. Dual-recipe pins at this line: all-files
`637c69fc5333e5a9403c79e1a3eccd76`, non-map
`9ee3a95234580770f21a7e3a4c15347a`. Consumers pinning `#v0.1.7` re-pin to
`#v0.1.8` in the wave's consumer step, not by this tag.

- **Review-fix lane w21-L3 (registers `.reviews/2026-11-04/syncplay__docmaint.md`
  finding 2 = LW-051, + `.reviews/2026-11-08/REVIEW-w20L6syncplay.md` Minors;
  2026-11-08) — shipped docblock sibling-coordinate re-anchors + dialect-guard
  hardening; zero wire-semantics change.** (a) LW-051: the `memberId` docblock
  (`src/client.ts`) and the `PlaybackQueueItem`/queue-broadcast/`PlaybackSyncNudge`
  docblocks (`src/messages.ts`) cited phlix-server/phlix-hub coordinates that
  were un-stamped and stale since the register era (measured there at server
  `9d2a55d3`/hub `c511395d`, drifting ever since). Re-verified every cite line
  by line against the CURRENT sibling tips and re-anchored with era stamps:
  server cites at `c904aa4d` (getUserId re-derive sites :1080/:1132/:1178/:1228/:1321,
  your_id acks :1853/:1909, play rebroadcast :1108-1117, seek :1206-1211,
  queue broadcast :1295-1297, `GroupState` :1081/:921-926 and the nudge-field
  consts :179 RATE_STEP / :136 POSITION_TOLERANCE / :157 COOLDOWN — the
  :145 slot had for two eras been pointing at `SYNC_NUDGE_POLICY_ID`, not the
  cooldown), hub cites at `8913ae11` (per-connection uuid :694,
  `generateClientId()` :2766-2779, join-ack `your_id` :2059-2061, later-frame
  stamps :1954/:2186, queue narrowing :2319-2347 emitted :1959/:2367-2369);
  the `SyncPlayController.php:173`/`:267`/`:305` numbers still measured true
  and were kept, with the wording cured (`$memberId = $userId` derived from
  `$request->userId`, not assigned directly). Era-stamped cites elsewhere (the
  `@84e55800`/`@5731fc79`/`@f85f48ec` nudge and broadcast clusters) are
  era-promises and were left verbatim. Residual measured-but-out-of-scope
  cites named for a future lane: the `sendSeek` throttle docblock's
  `queue_limit_exceeded` `:1256` (measured today: cap-check :1276, sendError
  :1280) and `handleSeek` `:1182` (today that range is the auth-guard area;
  the broadcast sits at :1206-1211), both server `SyncPlayManager.php` @c904aa4d.
  (b) Guard hardening: the `test/dialectSsot.test.ts` server parser was
  single-quote-only, so an invented double-quoted `TYPE_*` const in
  `Messages.php` was invisible to leg 2 — added-constant drift would have
  passed the both-direction set equality the leg exists to enforce. Cured with
  a matching-quote backreference; red-first proved by a planted fixture (the
  pre-cure parser captured 1 of 3 consts). (c) Forward correction, register
  M5: the w20-L6 bullet's claim that renaming "one src entry ... reddens
  exactly its leg" overclaimed — src-entry mutations are NOT mode-independent:
  leg 1 reddens always, and with sibling checkouts visible legs 2 and 3 redden
  too (off-estate CI sees only leg 1). The guard header prose now says exactly
  that; the historical bullet stands verbatim per append-only law. Battery:
  parent 15f/433P+3skip (clean clone at `fd1255c6`) → 15f/434P+3skip
  (+1 = the new vacuity test, exact), strict 435P+2skip; lint/tsc clean.
  Shipped-docblock mirror moved the committed dist: deterministic build ×2,
  all-files aggregate `7a23256d1f23c8f34949dcace4e21c81` →
  `637c69fc5333e5a9403c79e1a3eccd76` (moved golden, permanent re-pin; the
  S253-style parity leg re-proves it CI-side); payload
  `phlix-syncplay.js`/`.umd.cjs` bytes UNMOVED (`f7e19892844ef0a1397a381910a3cd41`
  / `bfbdc58c60dcc6a8892eed2e3596e573`). Wire union untouched, no new codes,
  no version bump, no tag.
- **Drift-guard lane w20-L6 (register `.reviews/2026-11-04/wiring-hub.md`
  I7, 2026-11-07) — syncplay dialect catalog triplication SSOT hardening,
  JS-side live comparator; zero wire-semantics change.** The 19 canonical
  `syncplay_*` names are transcribed three times (this repo's `src/messages.ts`
  + SPEC §3 table, phlix-server `Messages::TYPE_*`, phlix-hub quoted literals
  under `src/SyncPlay/`); the audit proved the three-way set diff EMPTY but
  nothing compared the legs mechanically — a rename on any leg surfaced as a
  runtime mismatch, not a red test (contrast the settings ALLOWED_KEYS and
  MCP-scopes live comparators). New `test/dialectSsot.test.ts` ships the
  missing comparator: leg 1 pins SPEC §3 ↔ catalog as a SET always (previously
  row-by-row only); legs 2/3 parse the sibling PHP checkouts live
  (`PHLIX_SERVER_REPO`/`PHLIX_HUB_REPO`, else estate `../` siblings) with
  const-anchored server capture, comment-stripped hub capture, both-direction
  set equality, zero-capture vacuity reds, and a moved-target fail-loud; a set
  but invalid env path throws at collection. Off-estate the legs skip LOUDLY
  (self-named skip tests; repo CI never claims cross-repo verification) and
  `PHLIX_DIALECT_GUARD_STRICT=1` flips invisible checkouts red for one-machine
  estate sweeps. Parser self-tests on synthetic fixtures guard the guards.
  Teeth proven by executed mutation probes: a server rename+invention reddened
  exactly the server leg; a hub rename exactly the hub leg; a SPEC row mutation
  and a catalog deletion each reddened exactly leg 1; const-shape rot tripped
  the vacuity assert; a moved target threw the guidance error; strict mode with
  both checkouts absent went red listing them. Battery: parent 14f/427P (clean
  clone at `dfa1fe85`) → 15f/433P+3skip in both modes (CI-emulation clone =
  always-legs + loud skips; estate tree = cross-repo legs genuinely ran green
  at server tip `c904aa4d` / hub tip `8913ae11`). `src/messages.ts` gains the
  docblock note naming the mechanical pin — the shipped `dist/messages.d.ts`
  and the two maps carry it, payload `phlix-syncplay.js`/`.umd.cjs` bytes
  UNMOVED; committed dist re-vendored, deterministic build ×2 aggregate md5
  `7a23256d1f23c8f34949dcace4e21c81` (moved golden, permanent re-pin from the
  `0bacb877a82446ca5a28669a92c5c7b0` parent-era aggregate — the S253-style
  parity leg re-proves it CI-side). Wire union untouched, no new codes, no
  version bump, no tag; the PHP-side half of this family (shared canonical
  catalog module + hub live import + server cite comments) lands in the same
  commit group in its sibling lanes.
- **Fix-forward lane w11-L10-R (register `.reviews/2026-11-07/
  REVIEW-w11L10syncplay.md`, verdict PATCH-FIRST; 2026-11-07) — forward
  correction of the LW-045 case-fold claim + two hygiene cures; zero
  behavior-union change.** The entry below (kept VERBATIM as history —
  append-only law) states an uppercase `passwordHash` "can never
  authenticate": FALSE at the authority it cites — phlix-server
  `SyncPlayManager::groupPasswordGate` (read at tip `4a30962600`,
  :2238-2250) `strtolower`s the raw value BEFORE its `/^([0-9a-f]{64})$/`
  match, so an uppercase 64-hex digest case-folds and DOES authenticate on
  `:8097` (and `openssl dgst` prints lowercase — the parenthetical was
  doubly wrong). The shipped refusal is UNCHANGED and stays fail-CLOSED:
  canonical wire form is lowercase and this library refuses non-canonical
  shapes as a STRICTER-THAN-SERVER local fail-fast — but the law is now
  described as what it is in all four carriers (method docblock, runtime
  refusal message, `reviewWave11L10` header + uppercase dataset label;
  `dist/client.d.ts` re-vendored accordingly). Register Minor 2:
  `destroy()`'s `consecutiveSyncRejections` reset DELETED as unpinnable
  dead state (post-LW-046 every reader sits behind the terminal latch; the
  review's executed deletion probe kept the battery 425/425 green) — the
  field docblock and the `LW-043c` pin title were truthed to match, and the
  observable-reset law remains pinned on the sanctioned `onDisconnect` lane
  (`LW-043b`, untouched). Register Minor 3: the refusal-message builder is
  now coercion-safe — the former `String(raw).length` interpolation could
  crash on uncoercible garbage (`Object.create(null)` → engine TypeError
  replaced the curated message) and fabricated a "length of Symbol()" fact
  for symbols; length is disclosed only on the string arm. Adjudication
  disclosed: the register's mechanism was misattributed — `String(symbol)`
  is the legal explicit conversion and cannot throw (measured, node v24);
  the crash class is uncoercible objects, and the symbol leg was a
  fabricated-shape (and description-echo) issue, not a crash. +2 pins
  (red-first measured at `930a0d4`: exactly these 2 red, 43 holding green;
  battery 14f/425P -> 14f/427P, delta = the 2 new teeth, no golden moved).
  Wire union frozen, `time-sync.ts` zero-diff, no tag, no version bump
  (v0.1.8 TAGGATE is a separate estate decision).

- **Fix lane w11-L10 (plan_review register `LW-045`–`LW-050`; reviews
  `syncplay__secnet` #3/#4/#5, `syncplay__crossfe`, `syncplay__asphp` #6,
  2026-11-06) — password-hash shape gate, terminal `destroy()`, ratified
  ungrouped `host_elect` pin, wire-unit annotations, receiver-side
  `protocol_version` value mirror, consumer-bound `server_time` trust
  window. Receiver hardening only; zero error-code-union change, zero new
  wire vocabulary.**
  - **LW-045 (src):** `createGroup`/`joinGroup` now refuse a present-but-
    malformed `passwordHash` with a `TypeError` BEFORE building the frame —
    accepted domain is the shape the server gate itself admits
    (`SyncPlayManager::groupPasswordGate`: `/^([0-9a-f]{64})$/` +
    `hash_equals`): 64 LOWERCASE hex, or absent. A mis-passed plaintext,
    short/long/non-hex or uppercase value can never authenticate, so it is
    refused locally instead of shipped as wire theater; the refusal message
    reports only typeof + length (never the value — it may BE the secret).
    Disclosed fixture moves: two `client.test.ts` goldens carried the
    never-wire-usable `'deadbeef'` stand-in and moved to a real sha256 hex
    with the law restated in place.
  - **LW-046 (src):** `destroy()` is now LITERALLY terminal (the m18 docblock
    always promised INERTY): a `destroyed` latch set before any teardown
    silences `handleIncoming` entirely (no callbacks, no drop reports), turns
    the void senders (`createGroup`/`joinGroup`/`pingTime`) into no-ops, and
    closes two coalescer timer holes — a `send` sink re-entering `sendSeek`
    during a synchronous dispatch can no longer orphan an untracked flush
    timer (leading-edge and re-arm sites open only when no window is owned),
    and a sink calling `destroy()` mid-flush no longer gets a blind re-arm on
    a corpse (post-wave the instance provably owns ZERO timers;
    `vi.getTimerCount()` pins). The boolean senders keep the existing
    `group === null` false-law. Reshaped golden (disclosed): `LW-043c` had
    probed the streak reset by re-pinging AFTER `destroy()` — exactly the
    forbidden usage; the observable-reset law stays pinned on the sanctioned
    `onDisconnect` lane (`LW-043b`) and the probe became terminality law.
  - **LW-047 (docs + test):** the ungrouped `host_elect` announcement is
    ratified-intent, not an oversight: SPEC §4's Grouped-delivery law names
    `host_elect` the EXCEPTION (9268b66/LW-044), the frame carries no
    `group_id` to scope by and banner consumers act on the id alone. Cure is
    a `handleHostElect` docblock banner + a named law-pin so a future
    consistency sweep cannot silence the path.
  - **LW-048 (src):** `SyncPlayMember.joined_at` and
    `GroupStatePayload.created_at`/`last_activity_at` now name their unit at
    the type: UNIX SECONDS (server `time()` stamps; SPEC §4 family (ii)) —
    the ms law covers POSITIONS only; multiply by 1000 before ms clocks.
    Ships in `dist/messages.d.ts`.
  - **LW-049 (src + SPEC §2):** `handleIncoming` mirrors the server's
    `protocol_version` VALUE law on canonical frames (the codec stayed
    presence-keyed and the hub `:8804` still gates nothing, so pre-wave a
    version-2 frame drove the v1 state machine unhindered). Non-integer or
    >-1 versions are refused through the existing
    `onFrameDropped('malformed')` machinery — no new drop vocabulary — and
    absent/stale integers (`0`, negative) fall through exactly like the
    server's `is_int` arms; foreign vocabulary still reaches
    `onUnknownFrame` untouched. SPEC §2 records the receiver-side mirror.
  - **LW-050 (src + SPEC §4):** `serverTimeOrNow` — the single consumer
    boundary for `server_time` — now TRUSTS only plausible wall-clock
    magnitudes (`≥ 1e12` epoch-ms, or `[1e9, 4e9)` epoch-seconds 2001→2096);
    any other finite stamp (a monotonic-uptime `9e11` the pure
    `serverTimeToMs` heuristic folds to year-30540's `9e14`) takes the same
    honest clock-estimate fallback an absent stamp already got. The bound is
    ABSOLUTE, not estimate-relative — fake-clock goldens hold.
    `serverTimeToMs` math UNTOUCHED (pinned). SPEC §4 Delivery-policy records
    the consumer-bound trust window.

- **Fix lane w02-L10 (plan_review register `LW-041`–`LW-044`; reviews
  `syncplay__asphp` #2/#3, `syncplay__crossfe` #2–#5, `syncplay__secnet` #2;
  `LW-099-b` attestation + `LW-100` owner-gate park, 2026-11-06) — inbound
  identity refusals, state-fold position clamps, degradation-streak honesty,
  grouped-delivery law. New wire SEMANTICS at the client boundary; zero
  error-code-union change.**
  - **LW-041 (src):** garbage identity folds retired. A `group_state` whose
    `group.group_id` is not a string is now refused WHOLE
    (`onFrameDropped('malformed')`) instead of folding into a `''`-named
    phantom room every `group_id ===` derivation would share; a
    `playback_sync` without a string `member_id` is refused instead of
    delivered as the anonymous `''` speaker. Cached group + `onState` stay
    untouched on refusal (refuse-garbage precedent: handleChat/handleTyping).
  - **LW-042 (src + SPEC §4):** the `group_state` fold applies the
    `positionOrDrop` bounds to `playback_position` as CLAMPS — floor 0,
    ceiling the fold's own `current_media_duration` (absent/non-finite
    duration invents no ceiling; the ratified non-finite→0 fallback stays) —
    because §10.2's adoption law feeds the folded value verbatim to every
    player. New SPEC §4 "State-fold alignment (LW-042)" block; commands keep
    the drop law.
  - **LW-043 (src):** a matched pong whose `server_time` is absent or
    non-finite now COUNTS as a rejection on `onSyncDegraded` (it measured
    nothing; the silent arm made a broken server look like steady measuring),
    and the streak resets in `onDisconnect()` / `destroy()` — it is
    per-connection measurement history. M-SYNCPLAY-13 slot release untouched.
    Golden moved (disclosed): the "NON-FINITE pong ... degrades nothing" pin
    flipped to `degrades [1]` with its title rewritten.
  - **LW-044 (src + SPEC §4 + tests):** Grouped-delivery law — play/pause/
    seek/sync/queue-broadcast fan-out is room-scoped and carries no
    attributable room for a client with no group; such frames are refused
    whole (`'malformed'`, zero union change — the reason already documents
    non-string ids). Named exceptions with honest ungrouped producers stay
    live: `error`, `time_sync`/`time_pong`, `group_list`, `chat`, `typing`,
    `host_elect`, INFO message-frames; a join-announcement INFO names nobody
    ungrouped (its message half still rides). New SPEC §4 blockquote.
    Goldens moved (disclosed): the "queue frame outside a group still
    surfaces" wire-truth pin is RETIRED and flipped to refusal; the
    leaveGroup-stray-frames teardown pin expects the queue refusal (chat
    still fires); ~25 playback_sync/queue/command pins across
    `consolidatedGuards`, `playbackSyncNudge`, `chatQueueFrames`,
    `specUnitLaw`, `client.test` were seeded with a group so they keep
    measuring their own law instead of the new gate (self-echo-suppression
    controls seeded for honesty though they stayed green).
  - **LW-099-b (attestation, zero touch):** `src/time-sync.ts` NTP offset
    sign matches the estate law — `offset = serverRecv − clientSend +
    trunc(oneWay)` byte-parallels phlix-server `TimeSync.php:152` and SPEC
    §5's `t2 − t1 + oneWay`; already pinned in `time-sync.test`. No change
    made (owner-ruling territory; crossfe #10 concurs: correct-to-law).
  - **LW-100 (PARKED, owner-gated):** the hub-relay identity seam
    (`adoptIdentity`, README "Relay mode") is NOT touched — implementation
    awaits the owner ruling; recorded in the lane report.
  - Gates: vitest serial 13f/382P/0F (baseline measured 13f/370P; +12 pins
    red-first, evidence `/tmp/opencode/w02-L10-red-parent.log`), typecheck
    and eslint 0, dual-recipe build deterministic ×2 (dist aggregate md5
    f796fa8b24baac0f818d85d7183c7f78), dist committed fresh.
- **Fix lane L10 (plan_review register `LW-021`–`LW-026`; reviews
  `syncplay__asphp` #1/#4/#8, `syncplay__crossfe` #1/#6/#9/#11,
  `syncplay__docmaint` #1/#3/#5/#6/#7, 2026-11-03) — README reconnect recipe
  single-fire, wire-coordinate re-anchor + era stamps, hook/docblock truth,
  docs-surface completion, engines floor; zero wire-semantics change.**
  - **LW-021 (major, README):** the backoff recipe double-fired `onDrop` —
    transports raise `error` *then* `close` per failure and the snippet wired
    both handlers straight to it, so every blip armed two reconnect timers
    (the handle was never cleared) and a clean open left a zombie fallback
    dial. The recipe now counts each socket's drop once and cancels the
    pending timer in both `scheduleReconnect()` and `onopen`. The ordering
    law lines (`client.onDisconnect()` before every reschedule; `attempt = 0`
    only on a clean open) are unchanged; SPEC §10 defers to this snippet as
    the estate recipe, so the cure is the estate recipe.
  - **LW-022 (src):** `handleGroupList`'s CONSOLIDATED M10 guard was a
    `some()` whose body was only comments — it deleted nothing; the `filter`
    below was always the real guard. Dead block removed and the M10
    annotation re-homed onto the filter. Zero behavior change (the M10 pins
    in `test/consolidatedGuards.test.ts` stayed green UNMODIFIED).
  - **LW-023 (src docs + tests + README):** the `onUnknownFrame` option
    docblock claimed ONLY non-canonical types reach the hook; the
    dispatcher's default arm in fact forwards the four canonical types that
    have no inbound arm (`group_create`/`group_join`/`group_leave` echoes,
    stray `time_ping`). Option docblock, `UnknownFrame` type docblock,
    README, and the overclaiming test name + comment cured to the real
    routing law; a new doc-law pin feeds all four types through
    `handleIncoming`. No dispatcher arms added — surfacing unhandled
    canonical echoes through the extension hook is the shipped behavior.
  - **LW-024 (README):** wire-coordinate clusters re-anchored by measurement
    at the current tips — server `SyncPlayManager.php` your_id
    `:1853`/`:1909`, rebroadcast `:1107-1117`/`:1206-1211`, nudge
    `:1563-1565`/`:1587`, chat `:1338-1340`/`:1347-1350`, typing
    `:1401-1404`, `broadcastToGroup` default `:1986`, queue
    `:1295-1297`/`publishSnapshot :1302`; hub `SyncPlayRelayWorker.php`
    clientId `:694` + `generateClientId()` `:2766-2779`, your_id echo
    `:2057-2062`, chat trim-drop `:2398-2400`, chat broadcast `:2402-2405`,
    typing `:2432-2435` — every cluster now carries its era stamp (server
    tree @ `a63dc0db`, hub tree @ `30012378`) per SPEC §1 item 6, so future
    drift is detectable. The controller trio `:173`/`:267`/`:305` held.
  - **LW-025 (README + time-sync docs):** options list gains `onInfo` and
    `onFrameDropped`; the remaining public surface (`leaveGroup()` return
    law, `isHost`/`getGroup`/`getMemberId`/`getTimeSync`/`getSynchronizedTime`
    /`destroy`) is documented; the lower-level exports complete with
    `serializeMessage`, `isValidMessageType`, `ALL_MESSAGE_TYPES`, the
    `TimeSync` consts and `getSampleAgeMs`; the offset formula now shows the
    integer `trunc(rtt/2)` in BOTH the README and the `time-sync.ts`
    Algorithm header (the "reproduces the server formula exactly" claim was
    false by omission — `addSample` truncates, mirroring the server's int
    cast); `getAdjustedPosition` carries its consumer law — interpolate ONLY
    while the group is playing, HOLD the commanded position when paused.
    One adjacent micro-truth rode the export rewrite (disclosed, outside the
    six items): the stale `decodeMessage` README annotation now names the
    shipped return type (`RawMessage | UnknownFrame | null`).
  - **LW-026 (package.json):** `engines.node` floor `>=18.0.0` →
    `>=22.12.0` — the measured common floor of the dev/test toolchain
    (vitest 5: `^22.12.0 || ^24.0.0 || >=26.0.0`; vite 8:
    `^20.19.0 || >=22.12.0`), with the rationale carried in a strict-JSON
    `//engines` note (the file must stay `JSON.parse`-able — pinned).
  - Follow-on drift NOT in this lane's six items (reported, same stale
    generation): SPEC.md §4/§5/§6 coordinate cites and the doc-comment
    coords in `test/chatQueueFrames.test.ts`, `test/memberIdentity.test.ts`,
    `test/playbackSyncNudge.test.ts`, `test/seekCoalescing.test.ts`, plus
    the SPEC.md:774 formula that omits `trunc` like the cured README one did.
  - Gates: vitest serial 13f/370 (+1 doc-law pin; the +10 baseline figure
    369→370 measured, not blessed), tsc 0, eslint 0, dual-recipe build
    deterministic ×2 — dist rebuilt in the same commit because
    `handleGroupList` code moved (bundle bytes) and three docblocks ship in
    the `.d.ts`.

- **Review-cure wave (`REVIEW-CHANGES/syncplay.md`, 2026-11-03) — SPEC truth
  pass + one shipped-type docblock; zero wire-semantics change.**
  - **Major 1 (§4.6):** the pre-existing two-field error parenthetical was
    FALSE at the document's own era — `SyncPlayManager::sendError` is a pure
    delegate to `Messages::error` (server `SyncPlayManager.php:2025-2028` →
    `Messages.php:712-727`, era `98d7f691`, re-verified byte-identical at the
    current tip `8ebd9830`), the wire carries `error_code` on both carriers,
    and NO live `code`-field producer exists on `:8097` or `:8804`. The field
    block now names `error_code` the only live emitter field and marks `code`
    RETIRED-historical; the false "drops every frame from the other"
    consequence is deleted. The operative consumer MUST ("read `error_code`
    first, then fall back to `code`") is UNCHANGED — it mirrors the library's
    own defensive read order (`src/client.ts`) and now stands on its honest
    justification: tolerance for stale senders, not a second live channel.
    The same false sentence shipped inside the type declarations
    (`src/messages.ts` `ErrorPayload.error_code` docblock → `dist/messages.d.ts`)
    is cured comment-only, hence this entry discloses a dist rebuild.
  - **Major 2 (§4.3):** "No carrier stores chat history" contradicted server
    storage — `handleChat` retains the last 100 messages in group state
    (`SyncPlayManager.php:1331` → `GroupState.php:986-1000`, snapshot-persisted
    `:1105`/`:1200`). Reworded to the consumer-observable truth per the review
    cure: no carrier REPLAYS chat history to (re)joiners; retention is named
    with its verified coordinates; no frame ever delivers them. The m7/m12
    lead sentence and its pin are intact.
  - **Minor 3 (§4.1 matrix):** `updatePlayback()` cite renumbered
    `GroupState.php:714-722` → `:720-726` (measured at the stamped era
    `98d7f691`; identical at tip `8ebd9830`).
  - **Minor 4 (§8.5):** capacity-table `joinGroup :838` — file-less and
    one arm early — is now "joinGroup `SyncPlayManager.php:840`" (the
    `MAX_MEMBERS` guard line, measured at `98d7f691` and `8ebd9830`).
  - **Minor 5 (§2):** the hub bullet's four `SyncPlayRelayWorker.php`
    coordinates now carry their era stamp — `phlix-hub @ 3c4723f4` (where the
    deferred lane verified them), re-confirmed still exact at the current hub
    tip `31f694f4` per §1 item 6's stamp law.
  - **Minor 6 (date fiction):** the `2026-11-04` revision stamp on
    2026-11-03 work rotates to `2026-11-03` across the LIVE surfaces: SPEC
    document-revision stamp, the two `specDocLaw.test.ts` header/pin comments,
    and the deferred-lane stamp-currency pin (rotated from its measured red —
    it stays a deliberate literal tripwire; the m36 date-SHAPE pin guards
    rotatability). The tagged `[0.1.7]` CHANGELOG section keeps its
    `(sp-def, 2026-11-04)` sub-bullets VERBATIM — release history is never
    rewritten; this line is the forward record (rok05 precedent).
  - **+7 doc-law cure pins** (362 → 369): negative tripwires retire every
    false sentence on SPEC and in the shipped types, positive pins lock the
    corrected phrasings and coordinates, and a self-scanning pin keeps the
    stale date out of live surfaces.
  - **Dist disclosure:** the `src/messages.ts` comment cure ships through the
    declaration + source maps; deterministic `npm run build` ×2, JS payloads
    (`phlix-syncplay.js`/`.umd.cjs`) byte-identical, deltas limited to
    `messages.d.ts` + both `.map` files. New aggregates at this unreleased
    state: all-files `8e46105d791257ef3a2e4415065fff49`, non-map
    `3fa9c91a63a337d02753a83250ea3f1a` (the `[0.1.7]`-section pins below
    stay as released).
  - **Gates:** vitest serial 13f/369 (+7 exact), tsc 0, eslint 0.

## [0.1.7] - 2026-11-03

The review→fix campaign vein atop v0.1.6: the lib guard wave (boundary
frame law — malformed/garbage frames DROP at the decoder instead of
folding fabricated defaults into typed state; `onFrameDropped` /
`destroy()` seams, host-eviction `onMemberLeft`), the tooling wave
(true-UMD dual-format dist, ES2017 build target, types-first exports +
`sideEffects: false`, CI node 22/24 matrix with the committed-dist
freshness gate, two-tier audit, and the RELEASE.md runbook), three
SPEC/README prose-currency waves (clarify-only), and the deferred-lane
normalization wave recorded below. `src/` moved since v0.1.6 — unlike
that line's byte-ident dist — so the committed `dist/` here is rebuilt
output, deterministic ×2 at this release line; dual-recipe pins all-files
`6fc60aa93b505e7515c537407a7c5e62`, non-map
`b38b2b940cf8984cbd28c608f6c81be6`. The wire surface toward server/hub is
unchanged (no frame-type or error-code deltas; SPEC's wire-era stamp
correctly stays v0.1.6); the library's public surface grew additively.
Consumers pinning `#v0.1.6` (tizen, mobile, ui-internal) re-pin to
`#v0.1.7` in the wave's consumer step, not by this tag.

- **Deferred-lane normalization wave (`sp-def`, 2026-11-04) — SPEC + test only.**
  Owner opened the six deferred wire-semantics items (`.reviews/FIXLOG/syncplay.md`
  Deferred §: M1/M3/M5/M8/M12 + m10) under the "do what you can" triage. Each
  item's cure was split into (a) normalizing ALREADY-SHIPPED wire truth into
  SPEC prose, (b) genuinely-NEW wire behavior deferred to the contracts wave,
  and (c) owner/product calls. This entry ships only the (a) half; the (b)
  designs were appended to `.reviews/CONTRACTS-WAVE-BRIEF.md` as `R-SP-W2-01`
  …`R-SP-W2-05`, and the (c) items (M12 `wss://` transport MUST, M8
  degrade-to-last-known lib redesign) are on the owner reel. No `src/*.ts`
  changed, so `dist/` is untouched and there is no rebuild; the wire era stays
  v0.1.6 (a normative-surface stamp rotation only — see below).
  - **§2 (was M5):** new "`protocol_version` receive law" recording that the
    server `:8097` already refuses an inbound value it cannot serve with the
    registry `legacy` code `PROTOCOL_VERSION_MISMATCH` (drops one frame, socket
    survives — `MessageHandler.php:187-197`, server-pinned), that the hub
    `:8804` does NOT value-validate inbound (`hub.protocol_unsupported` is the
    time-sync status arm, not a version gate), and that the library decoder keys
    on PRESENCE only. Negotiation/"update required" → `R-SP-W2-01`.
  - **§4.2 (was M3):** new "Nudge exit-side law" — no rate-reset frame exists
    (server emits only `1 ± 0.1`, and nothing when in tolerance), the reporter's
    own `is_playing` is never consulted (a paused member still gets nudged), and
    the four convergence sub-laws are OPEN → `R-SP-W2-04`.
  - **§8.5 (was M1):** new observed-enforced-bounds subsection (handshake 30/60s,
    join-password throttle, `MAX_MEMBERS` 50, `MAX_QUEUE_SIZE` 1000 with
    `syncplay.queue_limit_exceeded`, nudge cooldown 1000ms) + the explicit gap
    (no command-rate / frame-size / field-length / close-code matrix today) →
    `R-SP-W2-03`.
  - **§8.4 (was M12):** a descriptive note that `:8097` binds plaintext
    `websocket://` and `wss://` is external termination; the "transport MUST be
    TLS" law is an OPEN owner+deployment call, no MUST minted.
  - **§9.3 (was m10):** new concurrent-connection law — `:8097` is
    one-seat-per-identity, last-wins (S289 re-home, server-test-pinned), the
    re-homed-out socket's close never evicts the survivor, and the hub is the
    opposite (per-connection uuid); true multi-device fan-out → `R-SP-W2-02`.
  - **§4.1 (was M8):** new `playback_state` emitter matrix — only `playing`/
    `paused` have command producers, `stopped` arrives via media-change/init
    (no media-end producer), `buffering` has NO producer; media-end + disband
    frames → `R-SP-W2-05`, lib degrade-to-last-known redesign → OWNER.
  - Document-revision stamp rotated `2026-11-03` → `2026-11-04` (normative text
    added in §2); Contents TOC updated for the new `§8.5` / `§9.3`.
  - **Gates:** `test/specDocLaw.test.ts` gains 18 pins (one describe per item +
    an era-cite/TOC/stamp-currency block) and one existing m36 pin is relaxed
    from a hard-coded stamp date to a date-shaped regex — the literal defeated
    its own "rotatable" title and had to move when the stamp legitimately
    rotated. `vitest` 13 files / 362 tests (baseline 344, +18 disclosed), `tsc`
    0 errors, `eslint` 0.

## [0.1.6] - 2026-11-02

The feature release the estate's consumers re-pin against (tag wave v0.1.6).
Additive client surface — watch-party chat/queue frames (`onChat` /
`onQueueChanged`, `sendChat` / `sendTyping`) typed to producer bytes, the seek
command-repeat coalescing throttle, the `host_elect` ghost-roster cure, ms
unit discipline, and `server_time` normalization across playback-sync
carriers — plus SPEC-correct NTP time-sync (`pingTime` single-flight,
`getSampleAgeMs`, `onSyncDegraded`) and typed boundary guards through the
frame handlers. Lands riders R-SYNCPLAY-02/-03/-04/-07 and the W-min119..124
minors vein; SPEC.md carries the corresponding wire truths. `dist/` is
committed build output, deterministic across rebuilds — dual-recipe pins,
all-files `0ee4e8d333cdc169edec1eef9e2c278c`, non-map
`2af88ce675702a037ae64856e9eaff79`. Consumers pinning `#v0.1.5` (tizen,
mobile, ui-internal) re-pin to `#v0.1.6` in the wave's consumer step, not by
this tag.

- **R-SYNCPLAY-07 rider (review riders W6/W7).** Comment currency in
  `test/specPlaybackSyncAuth.test.ts`: the header leg roster now mirrors the
  file's actual 7 `it`s (it still said "legs 1-5" after the M17 rider
  describe contributed legs 6-7), and its producer coordinate cites re-pin
  to the probe-day `origin/master` tips — server `SyncPlayManager.php`
  `NOT_HOST` `:1069/:1121/:1167/:1217/:1411` and `handlePlaybackSync`
  `:1481` @ 0b318623; hub `SyncPlayRelayWorker.php` `NOT_HOST`
  `:2116/:2218/:2387` @ 4578711f — now carrying an explicit era-stamp and
  hand-re-verify disclosure (the repo deliberately has no verify-cites
  machinery; the dev-only tool lives in phlix-contracts). SPEC §9's own
  correction prose keeps its truthful `@ 3cfd26c2`-era coords (venue law:
  the contract spec is untouched by this rider). Comments only — zero
  executable delta; suite held at 12 files / 289 tests, dist rebuild
  aggregate md5 unchanged.
- **W-min124 minors cluster (syncplay minors vein TAIL; review IDs
  `M-SYNCPLAY-03/-14/-16/-19/-32` cured).**
  - **M-SYNCPLAY-03 (`syncplay__crossfe` m3, ghost half):**
    `handleHostElect` now drops the departing member named by
    `elected_by` from the cached roster before the `foldHostId` crown
    recompute (is_host half was W-min119 M-SYNCPLAY-15). Both live
    producers emit `host_elect` ONLY on the host-leave path where
    `elected_by` IS the departed host (phlix-server
    `SyncPlayManager.php:941-944`; phlix-hub
    `SyncPlayRelayWorker.php:2073-2075`), and `:8097` follows the
    broadcast with no `group_state` — pre-fix the departed host was a
    permanent ghost in the model. Frames lacking a string `elected_by`
    keep the roster (no invented truth); a frame naming OUR OWN id can
    never self-evict.
  - **M-SYNCPLAY-14 (`syncplay__gameux` m3):** silent sync failures
    are observable. `TimeSync.getSampleAgeMs()` reports the newest
    sample's age against the injected clock (`null` when empty) —
    sleep/frozen-tab windows no longer serve "stable" unmeasurably;
    `onSyncDegraded(consecutiveRejections)` fires per matched-but-
    rejected round (rtt outside SPEC §5's window, realistic for high-
    RTT members) and resets on acceptance. The library deliberately
    invents no freshness threshold or degraded count — the server's
    `TimeSync.php` has neither; the consumer owns the policy.
  - **M-SYNCPLAY-16 (`syncplay__gameux` m5):** `onMemberLeft` —
    `handleGroupState` diffs the same room's outgoing roster against
    the incoming one and announces vanished members with their last
    known names (SPEC §6: a plain leave rides the next `group_state`,
    so the diff IS the signal). Joins are NOT diffed (they arrive as
    INFO frames; double-announcing is forbidden); room switches fire
    nothing.
  - **M-SYNCPLAY-19 (`syncplay__secnet` MINOR-3):** typed boundary
    guards across `handleGroupState` (strings / nullable-finite
    numerics / `playback_state` membership against the canonical four
    with `'stopped'` fallback), `handleError` (only STRING codes are
    forwarded), the pong numerics, the three `server_time` sites
    (shared `serverTimeOrNow` helper), `handleTimeSync`,
    `handleGroupList`, `normalizeMembers` / `normalizeQueue` /
    `normalizeNudge` and the chat timestamp: `JSON.parse`'s `1e999`
    → `Infinity` and a relay's `host_id: 123` can no longer flow into
    fields the model types `string` / `number` / `PlaybackState`.
  - **M-SYNCPLAY-32 (`syncplay__writer` MIN-13):** SPEC.md gains a
    `## Contents` anchor list and §4's six anonymous payload
    subsections are numbered `4.1`–`4.6` (§-refs no longer need
    names). Three existing heading-needle pins re-anchored to the
    numbered spellings (law unchanged).
- **W-min123 minors cluster (syncplay minors vein; review IDs
  `M-SYNCPLAY-06/-10/-12/-13/-21` cured).**
  - **M-SYNCPLAY-06 (`syncplay__docmaint` minor-4, docs):** the
    `TimeSync` Algorithm header now names the pong's echo arm — the t2
    line reads "(server_time in the pong; the server echoes the client's
    own t1 back on the pong as client_time)". Pre-fix the quad table
    documented only the pong's server stamp, hiding where t1 returns —
    the very field `handleTimePong`'s straggler guard matches on.
    (`framing.ts` carries no t1/t2 header; nothing to mirror there.)
  - **M-SYNCPLAY-10 (`syncplay__docmaint` minor-8, docs):** SPEC §5's
    reject bullet states the honesty it implied: the `rtt < 0` arm is
    client-side hardening the server's own `TimeSync.php` rejection
    omits (it bounds `rtt` above only), justified — a negative round
    trip arises solely from a corrupt/forged echo or a rewound clock,
    never an honest measurement.
  - **M-SYNCPLAY-12 (`syncplay__gameux` m1):** malformed playback
    positions are refused at the boundary instead of defaulted.
    `handlePlayback`, `handleSeek` and `handlePlaybackSync` previously
    coerced a missing/non-numeric `position` (resp. `to_position`) to 0
    and emitted a concrete jump-to-00:00 command (or fabricated
    re-anchor) the whole group obeys — no honest producer emits that
    shape, both live servers always stamp a finite number. The guards
    also refuse non-finite values (`Number.isFinite`), which the old
    ternaries silently passed through (`typeof Infinity === 'number'`).
    A genuine 0 still flows (type/presence check, not truthiness); the
    truthful `server_time`/`is_playing` fallbacks are untouched. The
    two coercion "defaults" law-tests flipped to the new drop law.
  - **M-SYNCPLAY-13 (`syncplay__gameux` m2):** `pingTime()` is
    single-flight. Stacked pings previously made every later echo
    mismatch the one recorded send time, so the refused stragglers
    starved the estimator; a call with a ping outstanding is now
    ignored, with an aging escape at `MAX_ACCEPTABLE_RTT` (an
    unanswered ping that old could only produce an rtt-rejected
    sample, so it is treated as lost — a dropped pong can never wedge
    sync forever). The slot now also releases the moment a pong
    matches, before the `server_time` gate, so a consumed round
    without a usable t2 cannot stall pacing. SPEC §10.1 carries the
    pacing paragraph; `onDisconnect()` slot-clearing (§10.1 item 3)
    unchanged.
  - **M-SYNCPLAY-21 (`syncplay__writer` MIN-1, docs):** two dead
    internal anchors repaired — §2's source-of-truth law cited
    "§6 divergences" (divergences live in §7), and the §9.1
    echo-suppression caveat cited a "Step B6 (host recompute)" that
    exists nowhere in the document; it now cites the §9 item 3
    server-set id law the host-recompute flow actually trusts.
  - Docs-law pins + 17 tests added; 15 pins red-on-parent at
    `b380481` (the three greens are post-cure behavior controls:
    position-0 control and the two slot-release paths, trivially green
    where no flight gate existed). vitest 263 (--no-file-parallelism,
    12 files), typecheck/lint 0, dist rebuilt deterministic ×2
    (aggregate md5 `bbca729e1ac84584a0b0f015a8b27a02`).
- **W-min122 minors cluster (syncplay minors vein; review IDs
  `M-SYNCPLAY-22/-29` cured, `-09` stale-verified).**
  - **M-SYNCPLAY-22 (`syncplay__writer` MIN-2, docs):** SPEC keeps its
    terminology split honest. Normative prose now names the server object
    by its wire name, **`group`** — the §4 `syncplay_group_list` scope
    sentence ("rooms the requester is a member of … a foreign room") and
    the §9.1 S294 exception ("one-member room") read groups; *room*
    survives only as the hub's dialect name (§8.4's
    "room lane"/"rooms are shadow-scoped" uses untouched). §2 gained the
    first-use definition: the wire object is a `group`, the hub's legacy
    bare-room dialect calls it a `room`. The package.json keyword
    `watch-party` stands — product branding, which the owner's open
    room-vs-watch-group ruling targets; this pass only aligned
    wire-naming prose. Docs-law pin red-on-parent.
  - **M-SYNCPLAY-29 (`syncplay__writer` MIN-10, docs):** README dropped
    its codecov badge — no CI step uploads to codecov (coverage ships via
    the `codacy/codacy-coverage-reporter-action` step,
    `.github/workflows/ci.yml:31-41`), so the badge pointed at a
    permanently-gray service. Docs-law pin red-on-parent.
  - **Stale-verified (no re-cure):** M-SYNCPLAY-09 — the CHANGELOG
    `## [0.1.5] - 2026-09-14` heading landed with W-min119's surgery
    (`6098ed2` — ancestor); post-tag commits correctly stay under
    [Unreleased] per W-min119's forward note (the reviewer's
    "move everything below [0.1.5]" premise was chronologically wrong).
- **W-min121 minors cluster (syncplay minors vein; review IDs
  `M-SYNCPLAY-02/-08/-23/-30` cured, `-04/-20/-31` stale-verified).**
  - **M-SYNCPLAY-02 (`syncplay__crossfe` m2, behavior):** `decodeMessage`
    no longer destructively collides with canonical frames carrying a
    legitimate top-level `data` field (`syncplay_info` — the server's
    `Messages::info` stamps `$info['data']` whenever the caller passes one).
    The deprecated Tizen unwrap now fires ONLY on envelopes WITHOUT
    `protocol_version` — canonical frames always stamp it (§1 item 4; the
    server's `Messages::frame` stamps it literally), so legitimate payloads
    survive decode untouched and the "no mutation" promise `onUnknownFrame`
    makes holds. Legacy-Tizen tolerance preserved exactly (the wrapper never
    carried `protocol_version`). Runtime pin red-on-parent.
  - **M-SYNCPLAY-08 (`syncplay__docmaint` 6 + `syncplay__writer` MIN-5,
    type + docs):** `HostElectPayload` now declares SPEC §4's optional
    `group_id?: string` (type-only, zero behavior — `handleHostElect` still
    reads neither it nor anything new). The §4 field line is annotated with
    the producer truth: the `:8097` leave broadcast
    (`SyncPlayManager.php:941-945` @814369eb) and the hub-relay broadcast
    (`SyncPlayRelayWorker.php:2073-2076` @f26eecad) omit it, and only the
    legacy `Messages::hostElect()` factory stamps it (no production caller).
    Compile pin red-on-parent (interface-typed fixture).
  - **M-SYNCPLAY-23 (`syncplay__writer` MIN-3, docs):** SPEC §1 gains item 7
    — **keyword discipline**: uppercase `MUST`/`MUST NOT`/`SHOULD`/`MAY` are
    RFC 2119 normative, lowercase is descriptive. Uppercased the
    load-bearing rule positions: §1 item 5 ("Clients MUST follow the
    shapes"), §4's RTT-derivation rule, §8.4's "`?token=` lane … MUST NOT
    be added to new code paths", and §10.1 items 2–3 (`group` MUST become
    `null`; a late pong MUST NOT seed). The error-field fallback got a
    decided voice — **MUST** read `error_code` first then fall back to
    `code`, with the split-emitter rationale inline (`Messages::error`
    emits `error_code` only; `SyncPlayManager::sendError` emits `code`
    only — consulting one silently drops the other's entire frames).
    Descriptive lowercase may/must stays legitimate under the new law.
  - **M-SYNCPLAY-30 (`syncplay__writer` MIN-11, docs):** the
    `onMemberTyping` docblock now cites a name d.ts readers can actually
    find in this package — `TYPING` in `SYNCPLAY_MESSAGE_TYPES` (wire
    `syncplay_typing`) — with `TYPE_CHAT_TYPING` attributed as the
    phlix-server constant. The review's suggested replacement
    `Messages::TYPE_TYPING` is DISPROVED at root: the server constant is
    `Messages::TYPE_CHAT_TYPING` (`Messages.php:111` @814369eb); the
    actual defect was a PHP-side name sitting unlabelled on the TS surface.
  - **Stale-verified (no re-cure):** M-SYNCPLAY-04 (inbound CHAT/
    PLAYBACK_QUEUE orchestrated via `onChat`/`onQueueChanged` +
    `sendChat`/`sendTyping`, `ec63a23` — ancestor; a `sendQueue` builder
    remains deliberately absent, the README states `onQueueChanged` as
    the only live queue signal), M-SYNCPLAY-20 (`TimeSyncPayload` models
    the real `:8097` status frame incl. the honest UNIX-seconds
    `server_time`, `handleTimeSync` parse-at-boundary drops the fabricated
    shape, `0247cc4` — ancestor; units law swept again by `3672447`),
    M-SYNCPLAY-31 (SPEC §4 group_state carries the queue delivery law and
    `(UNIX seconds — both carriers)` labels; the model carries
    `queue`/`created_at`/`last_activity_at` — `ec63a23` + `3672447`).
- **W-min120 minors cluster (syncplay minors vein; review IDs
  `M-SYNCPLAY-05/-25/-28/-33`).**
  - **M-SYNCPLAY-05 (`syncplay__gameux`, docs):** `onHostTransfer` is now
    announced WITH its defensive-only law on both surfaces (`src/client.ts`
    option docblock + README event row): §3 types `syncplay_host_transfer`
    client → server and no live producer emits it inbound (the server's
    `handleHostTransfer` answers with a broadcast `syncplay_group_state`,
    the hub with `syncplay_host_elect` + state) — consumers build transfer
    UX on `onState`/`onHostChanged`; the handler survives only for a future
    producer.
  - **M-SYNCPLAY-25 (`syncplay__writer` MIN-6, docs):** the stability
    threshold carries honest units everywhere this repo states it —
    SPEC §5 table row and rule now say `< 50` **ms²** (variance of ms) and
    name the statistic (population variance of the recent integer-ms
    samples); README and the `time-sync.ts` docblocks stop writing "50ms".
    The server's own "50ms" label (`TimeSync.php:39` @ `bc3b9b33`) is the
    same mislabel on the root's unit — owed to the server vein, named in
    the SPEC sentence so nobody reads it as a different threshold.
  - **M-SYNCPLAY-28 (`syncplay__writer` MIN-9, docs):** SPEC §1 gains item
    6 — server/hub coordinates are era-pinned snapshots, an `@ <sha>` stamp
    names the verified tree, class/method names are the durable anchors
    (the server moves daily; un-stamped cites were silently rotting). The
    §4 password-gate cluster is re-anchored to `bc3b9b33`
    (`groupPasswordGate` `:2157-2178`, create/join `:1779`/`:1832`; REST
    boundary `SyncPlayController::createGroup :158/:164`,
    `joinGroup :252/:262` under `src/Server/Http/Controllers/`), and the
    drifted `handleTimeSync` emit cite `:1653-1659` is rotated to
    `:1650-1658` on every live surface (SPEC, client, messages, both test
    headers; the CHANGELOG history keeps its era's cite verbatim per
    immutability).
  - **M-SYNCPLAY-33 (`syncplay__secnet`, docs):** the §4 `group_create`
    field line reads `(unsalted SHA-256 hex of the password)` at first
    definition — the algorithm's weakness class is stated where clients
    choose it, matching the gate note's existing "unsalted" prose.
  - **Verified-STALE: M-SYNCPLAY-17** (`memberId` sourced from the auth
    session, README identity contract + client.ts ctor law +
    `test/memberIdentity.test.ts` all landed via `b6efd82`/`a09506f`,
    ancestry-proven at this head — nothing left to cure).
  - Docs/test tripwires only beyond M-15's behavior; `test/specDocLaw.test.ts`
    grows 8 pins (red 8/8 at the W-min119 head, green here). dist
    re-emitted deterministic x2 at this commit.
- **W-min119 minors cluster (syncplay minors vein; review IDs
  `M-SYNCPLAY-15/-11/-24/-26/-27`).**
  - **M-SYNCPLAY-15 (behavior; `syncplay__gameux` m4):** `handleHostElect` /
    `handleHostTransfer` now fold `host_id` and recompute
    `members[].is_host` in the SAME mutation (`SyncPlayClient.foldHostId`).
    Spreading the old roster left the crown on the outgoing host until the
    next `group_state` — and the `:8097` host-leave path fires `host_elect`
    with NO following `group_state` (phlix-server
    `SyncPlayManager::leaveGroup()`), so the stale flags were permanent for
    the cached session and the model contradicted its own normalization law
    ("host_id is authoritative"). This also carries the is_host half of
    `syncplay__crossfe` m3 (minors M-SYNCPLAY-03, W-min124 — that batch's
    lane finds it cured; the drop-the-departed-host half is NOT done here).
    +3 tests in `test/client.test.ts` (red-first 3/3 at the pre-fold folds);
    dist re-emitted at this commit.
  - **M-SYNCPLAY-24 (`syncplay__writer` MIN-4, docs):** the §3 direction row
    for `syncplay_time_sync` is `both` (the server registers an inbound
    handler; §4 now names what the request arm buys) — the fastest-read
    contract surface no longer under-labels the type.
  - **M-SYNCPLAY-11 (`syncplay__docmaint` minor 9, docs):** the README
    backoff recipe names its own tension — the `Math.random()` there is
    consumer-side transport code outside the module-scope purity claim
    (which binds this library's `src/`), and the ordering lines are flagged
    load-bearing per SPEC §10.1/§10.2.
  - **M-SYNCPLAY-26 / M-SYNCPLAY-27 (`syncplay__writer` MIN-7/MIN-8):
    CHANGELOG structure + truth.** Heading surgery only; historical text
    verbatim. The stray second `## [Unreleased]` that sat between `[0.1.2]`
    and `[0.1.1]` is deleted; `[0.1.0]` is dated (`2026-06-26`); a dated
    `## [0.1.5] - 2026-09-14` (tag `b82d4f3`'s date) section is cut at the
    buried release bullet. The 2026-09-29 SPEC-lane entries above the bullet
    (`a995b1a` carrier flip, `53e215a` annotation lane) stay in
    `[Unreleased]` — they are tag descendants (`git merge-base` proof in the
    W-min119 report), contradicting the reading that they shipped inside
    v0.1.5; the annotation-lane entry was additionally relocated above the
    new heading, and the SPEC cite-refresh in that pair is superseded by
    W-min120's re-anchor. **M-SYNCPLAY-27 (the fallback re-add):** the 0.1.3
    entry below states the `?? 0` / `?? 'stopped'` fallbacks in
    `handleGroupState` were "genuinely dead" and removed; the S416
    members-dict fold (`673e3d4`, v0.1.4 era) silently re-added them so the
    tolerant dict/array fold keeps the typed model total on legacy or
    hand-built frames. Behaviorally invisible for conformant servers; the
    historical entry stands verbatim and this line is the honest
    forward-dated note.
  - New `test/specDocLaw.test.ts` tripwires the cured doc laws (§3 direction
    row, single-`[Unreleased]` + dated-section CHANGELOG structure, README
    purity reconciliation) — silent reverts redden there.
- **R-W3 riders wave (R-SYNCPLAY-03): `handleGroupState` now cancels an open
  seek-coalescing window when the state replaces the group.** A
  `joinGroup(B)` landing while room A's throttle window was open let A's
  pending target flush as a trailing `PLAYBACK_SEEK` stamped with B's
  `group_id` (the flush reads `this.group` at window-close). Same
  "belongs to the room we are leaving" law `leaveGroup`/`onDisconnect`
  already enforce, extended to the replacement path; a SAME-group
  `GROUP_STATE` re-delivery is a state refresh and keeps the window alive
  (pinned). +3 tests in `test/seekCoalescing.test.ts` (red-first: the
  A-target-into-B and cross-room-new-leading-edge symptoms both convicted
  pre-cure); dist re-emitted at the same commit.
- **R-W2 riders wave (R-SYNCPLAY-02): the README
  `:8804` relay sentence is law-complete on BOTH admitted carriers.** The
  sentence read "accepts the bearer subprotocol **only**" — true only in the
  browser frame the paragraph opens with; the hub's
  `SyncPlayRelayWorker.php:54-57` honors an `Authorization: Bearer` header on
  the upgrade request too (non-browser runtimes), and SPEC §8.4's carrier
  table — the contract authority — has stated "(or `Authorization: Bearer`
  header)" since S237. The fixlog O1 for M-SYNCPLAY-07 prescribed exactly this
  parenthetical for the next prose pass touching the file. Zero behavior
  change; docs-only, SPEC untouched; `?token=` refusal law verbatim-held.
- **M-SYNCPLAY-17 rider: the src doc-comment repeat-sites of the §9 roster
  fiction are cured to producer truth (second lane on the same item; the
  sibling cure `eff7fec` shipped SPEC/README + the tripwire and left these
  two lines as its named out-of-whitelist rider).** `src/client.ts` carried
  the same contradiction in comment form: the playback-section banner
  claimed "host only; server rejects non-hosts" while sitting above
  `reportPosition` (whose `PLAYBACK_SYNC` the live producers accept from ANY
  authenticated member — SPEC §9 item 2 as corrected), and the
  `reportPosition` docblock hedged "typically host-driven" — THAT one-liner
  shipped verbatim in `dist/client.d.ts`, teaching the wrong side into every
  JS consumer's IDE. Now: the banner names the real gate set
  (play/pause/seek/queue/transfer) and exempts the report; the docblock
  states member-permission with the §9 item 2 / §9.1 / S446 cites and rules
  host-driven pacing a convention, "never an authorization precondition".
  Zero behavior change — the library never gated a non-host report (the
  fiction was comment-only, enforcement-true already); locked by two new legs
  in `specPlaybackSyncAuth.test.ts` (red-on-parent at `eff7fec`: exactly 2
  rider legs red, the 5 cure legs green). Suite 211 → 213 (+2 exact, full
  serial `--no-file-parallelism`); typecheck + lint clean. DIST MOVES:
  `dist/client.d.ts` re-emitted with the cured docblock (bundle + umd bytes
  unchanged; map `sourcesContent` re-embeds src); builds ×2 deterministic,
  aggregate md5 `428b3da4ff5257232071fdf22b283039`. v0.1.6 wave rider.
- **M-SYNCPLAY-17 lane: §9's host-only command list now equals the live
  producers' gate set, and `playback_sync`'s member-permission law is stated
  affirmatively (review `syncplay__writer` MAJ-3; docs + tests + this entry
  only — zero executable surface change: `dist/` rebuilt twice, byte-ident
  to the committed bundle both ways, `git status` on `dist/` empty, no
  `.d.ts` movement).** §9 item 2 had declared `syncplay_playback_play` /
  `_pause` / `_seek` / `_sync` and `syncplay_host_transfer` host-only MUSTs
  while §9.1 three lines later called `syncplay_playback_sync` a STATE
  REPORT broadcast to EVERY member. The producers settle it against the doc,
  not between the doc's halves: the `NOT_HOST` gates sit on play/pause/seek/
  QUEUE/host_transfer (phlix-server `SyncPlayManager.php:1071, :1123,
  :1169, :1219, :1413` @ 3cfd26c2 — the old list wrongly INCLUDED `_sync` and
  wrongly OMITTED the gated `_queue`) and `handlePlaybackSync` :1483 guards
  only authentication (:1490) and membership (:1498) before ingesting every
  reporter's position (:1513) for the S446 per-member drift policy (:1530,
  nudge slot :1562) — its own docblock :1452: "Any member can request a
  playback sync". The hub relay carries the same law:
  `handleCanonicalPlaybackSync` :1661 (docblock :1650 "state report, anyone
  may send"; sole guard `NOT_IN_GROUP` :1665) with gates at :1605/:1707/
  :1873 (phlix-hub @ 34ae8e3e). Shipped: the corrected item-2 list plus an
  affirmative member-permitted clause ruling the ungated sync arm
  INTENTIONAL LAW, not a server gap (S446 and §9.1's S294 re-anchor exist
  only because non-hosts report); §4's "Playback control" heading retitled
  (its unscoped "(host-only on the server…)" parenthetical had contradicted
  the sync field block directly beneath it); the README quick-start's
  copy-paste example moved `reportPosition` out of the "Host-only controls"
  block — a server team following the old text would 4xx every non-host's
  position report. New tripwire `test/specPlaybackSyncAuth.test.ts` (+5):
  item-2 list ≡ producer set, the affirmative clause + ruling sentence, the
  §9.1 held-side sentence (the cure may not flip the true side), §4 heading
  scoping, README block membership. Red-on-parent: 4 of the 5 legs red at
  72e8aac3f (the held-side pin is green on both sides by design). Suite
  206 → 211 committed (+5 exact, measured full serial against the M16 tip
  34cf0a56; typecheck, lint, and build ×2 (aggregate md5
  `feef378e40c177f3e080bb82df323cd7`, identical both runs and to the
  committed `dist/`) all clean.
- **M-SYNCPLAY-16 lane: the §4 `time_sync` field block is producer-verified
  AND tripwired (review `syncplay__writer` MAJ-2; test + this entry only —
  zero executable surface change: `dist/` rebuilt twice, byte-ident to the
  committed bundle, `git status` on `dist/` empty, no `.d.ts` movement).**
  MAJ-2's cure had already landed pre-campaign at `0247cc4` ("TIME_SYNC
  model matches real wire", review `syncplay__crossfe`) — the stub line the
  review quoted was that commit's minus-line — so the item was STALE at
  dispatch (the writer review ran against a clone older than the cure; the
  SYNC-13/14 pattern). This lane disk-verified the §4 block field-for-field
  against the producer at phlix-server tip c22b9d2e
  (`SyncPlayManager.php:1652-1660`: member_id, group_id, server_time via
  `time()` — SECONDS, offset_ms, latency_ms, drift_rate float ≈1.0,
  is_stable bool; envelope keys belong to §2) and added the first
  field-block leg to `specUnitLaw.test.ts`: the seven keys pinned as an
  ordered set against the producer array literal, the `client_time` absence
  stated affirmatively, and the block's per-field unit claims cross-checked
  against the §4 named-exception roster that lists the `time_sync` arm.
  Red-on-parent both ways: at `0247cc4~1` the block-side pins trip (stub
  era), at `a09506f` the roster cross-check trips (pre-M15 era) — the leg
  is green only where block AND roster coexist. Suite 205 → 206 (+1
  exact); typecheck and lint clean.
- **SPEC §4 is now the SINGLE time-unit law with the named `:8097` seconds
  exception; every mention-site and §8.4/§2 delegate to it (fix lane
  M-SYNCPLAY-15, review `syncplay__writer` MAJ-1; docs + tests only — zero
  executable surface change: the emitted bundle is byte-ident, `dist/`
  untouched, no `.d.ts` movement; v0.1.6 wave rider).** The law and §8.4's
  quirk disclosure used to be two separate law-statements about the same
  `server_time` field — the contract-text hazard that shipped mobile's
  2×-undercorrect bug class. Shipped: §4's UNIT LAW block (ms is the rule;
  `server_time` on the `:8097` server-stamped arms — `playback_sync` group
  echo + S446 nudge unicast, `time_sync` advisory, play/pause/seek echo
  fallback — is the ONE named per-carrier exception; the hub NEVER stamps a
  seconds `server_time`; `time_pong` is ruled ms on both carriers), the honest DELIVERY
  POLICY (playback arms normalize at parse via `serverTimeToMs`; the
  `time_sync` advisory is the one arm delivered VERBATIM as the unit-named
  `serverTimeSec` — curing a live docs-lie: the previous §4 text claimed EVERY
  delivered `server_time` was normalized, which `handleTimeSync` never did),
  §8.4 and the §2 footnote re-pointed to §4 as the single authority, all five
  §4 `server_time` mention-sites annotated inline, and unit labels added to
  `group_state.created_at`/`last_activity_at` (verified `time()` on server
  `GroupState.php:241-242`, UNIX seconds on hub `SyncPlayRelayWorker.php:1367`
  too). r2 — review `syncplay__writer` M15r1 RF-1: the re-pointed §2
  footnote's BODY initially kept a hub-wide-ms universal that contradicted
  §4 (ii)'s roster seconds (and grouped the JWT `exp` claim as ms); the
  footnote is now a roster-consistent detail site — every `:8804`
  §3-catalog unit is delegated to §4 (hub `server_time` ms; roster/lifecycle
  stamps UNIX seconds there too, hub bytes cited), and only the out-of-band
  `pending_command.issued_at` metadata stamp is stated as fact, expressly as
  outside §4's field scope; this bullet's NEVER-stamps claim is bounded to
  `server_time` accordingly.
  Producer bytes re-verified at phlix-server `c22b9d2e`
  (`:1076`/`:1128`/`:1175` `?? time()`, echo `:1517-1524`, nudge
  `:1569-1585`, `handleTimeSync` `:1652-1660`, `TimeSync::processPing()` ms)
  and phlix-hub `5731fc79` (`nowMs()` stamps, `canonicalInt` pass-through).
  New `test/specUnitLaw.test.ts` (10): 8 SPEC-text pins (law heading, named
  exception arms, docs-lie tripwire, mention-site coverage, no-second-authority
  tripwires — all red on parent `a09506f` — plus the r2 footnote-BODY
  roster-consistency pin, red on the r1 head `3672447`) + 2 behavioral pins of
  the documented delivery policy. vitest 195 → 205 (+10 exact).**
- **`memberId` ↔ `your_id` identity contract DOCUMENTED; README example cured
  to join-response truth (fix lane M-SYNCPLAY-12, review `syncplay__gameux`
  M5; semver PATCH — documentation + tests only, zero executable surface
  change: the emitted bundle is byte-ident, only `.d.ts` doc comments and the
  maps moved; no API change, and the considered warn-once dead-host detector
  was deliberately NOT shipped — routing a non-wire code through `onError`
  would pollute the contracts-governed code namespace and the lib owns no
  logger seam, so the coupling is pinned by tests on the existing surface
  instead).** The three local identity decisions (`isHost()`, the
  play/pause/seek echo suppressions) compare the ctor `memberId` against
  server-stamped ids, but nothing stated they are ONE identity — and the
  README taught the fabricated-literal shape that made mobile's dead-host bug
  (true host reads `isHost()` false forever; own echoes arrive stamped with
  the derived id, miss suppression, double-apply). Shipped: the full law on
  `SyncPlayClientOptions.memberId` with both-sides producer cites (`:8097`
  stamps the JWT subject — phlix-server `SyncPlayManager.php:1799`/`:1855`,
  REST `SyncPlayController.php:173`/`:267`/`:305`, rebroadcast
  `:1084-1093`/`:1182-1187`; `:8804` stamps a hub-generated per-connection
  uuid — phlix-hub `SyncPlayRelayWorker.php:423` + `generateClientId()`
  `:2107-2120`, echoed at `:1486-1491` — with the adopt-from-`yourId` duty and
  the mobile audit-H4 precedent named), `onState`'s `yourId` docblock, the
  surface-verbatim rationale in `handleGroupState`, an `isHost()` coupling
  note, SPEC §9.2 (client-side coupling — additive § to the section that
  defines the identity contract), a README "Identity contract" section +
  table, and the example sourcing `memberId` from the auth store instead of
  `'member_123'`. New `test/memberIdentity.test.ts` (6): `isHost()` true ONLY
  for the join-stamped id, the permanent-false + double-apply mismatch
  symptoms pinned on fake producer frames, self-vs-other echo suppression, and
  the corrected README flow exercised as code. vitest 189 → 195 (+6 exact).**
- **Watch-party chat and queue frames are ORCHESTRATED — `onChat` /
  `onQueueChanged` + `sendChat` / `sendTyping` (fix lane M-SYNCPLAY-11, review
  `syncplay__gameux` M4; semver MINOR — additive public surface, no existing
  shape changes).** The dispatch arms for inbound `syncplay_chat` and
  `syncplay_playback_queue` were silent ignores: the two party-wire frame
  types SPEC §4 documents could reach a consumer only by sniffing raw frames
  (`syncplay_typing` had an `onMemberTyping` handler but NO sender, making the
  indicator one-way; chat had neither arm reachable). Shipped: two new
  optional callbacks matching the repo options idiom — `onChat(memberId,
  memberName, message, timestampMs)` fed the broadcast's PRODUCER BYTES
  (server `SyncPlayManager.php:1323-1326`, hub
  `SyncPlayRelayWorker.php` :1795-1799: `member_id`/`member_name`/`message`,
  no `group_id`; envelope
  `timestamp` is authoritative ms on both carriers) with per-field coercion
  (absent `member_name` → `''`, never an invented `Unknown` — that fallback
  is the server's record-level law, not the library's) — and
  `onQueueChanged(queue)` reusing `normalizeQueue` verbatim, folding the
  cached group WITHOUT re-firing `onState` (the `handleHostElect` precedent)
  because the producers do NOT re-broadcast `group_state` after a queue
  update (server :1271-1278 — `publishSnapshot()` is internal HTTP-worker
  only): this frame is the ONLY live queue signal. Both handlers REFUSE
  garbage per the `handleGroupList` precedent (chat needs string `member_id`
  + `message`; a queue frame without an array is dropped whole — `[]` means
  "cleared" and never mixes with "no frame"; refusals
  (`queue_limit_exceeded`/`NOT_HOST`) arrive via `onError`, never here).
  Chat fan-out INCLUDES the sender on both carriers (:1932 default
  `$excludeIds = []`; hub call omits it — the server's "excluding sender"
  docblock is stale prose, disk-verified @84e55800/5731fc79) so the library
  surfaces the echo and documents the render-from-callback-only law; typing
  is the documented exception (its broadcast EXCLUDES the sender :1380/
  :1828). New senders `sendChat(message)` / `sendTyping(isTyping)` mirror
  the PHP factories `Messages::chatMessage` (:564-574) / `chatTyping`
  (:590-600) — envelope + `group_id`/`member_id`/payload, no-ops outside a
  group (the `sendPlay` precedent). The `onUnknownFrame` law (S298) holds
  UNCHANGED: no canonical type may reach the hook — the bug-adjacent S298
  pins that fed CHAT/PLAYBACK_QUEUE assert `unknown === 0` and stayed green
  UNMODIFIED (only their stale "not orchestrated" comment cured). New
  exported payload types `ChatBroadcastPayload` / `QueueBroadcastPayload`
  pin the inbound wire shapes. This cure owns NO timers: handlers are
  synchronous folds/dispatches (fake-timer zero-count pin + stray-frames-
  after-teardown safety pin). SPEC §4 amended ONLY where it drifted from the
  producers: the two single-shape blocks rewritten both-directions (the
  broadcast shapes genuinely differ from the outbound factory shapes — no
  `group_id`/`member_id` claim, `member_name`/`added_*` per-carrier law,
  silent blank-drop :1314-1316/:1791-1793), the playback_queue "carried but
  not orchestrated (ignored by design)" law retired; README gained the party
  usage + law section. The `group_state.group.queue` half of the review was
  ALREADY cured at `d687560` (`SyncPlayGroup.queue?` via `normalizeQueue`) —
  untouched, disk-verified. Red-on-parent: 13 of 15 new-file tests fail at
  `87fd030` (the 2 green are the garbage-refusal cases, vacuous on a parent
  that drops everything). Serial suite 7 files / 174 → 8 files / 189 tests
  (+15 exact); typecheck/lint clean; `dist/` rebuilt deterministically
  (aggregate md5 `4fd23470b0856eada8edd9553bcc8f4d` ×2). Consumers pin
  `#v0.1.5` remotely — live for them at the v0.1.6 tag wave (rider note).
- **`server_time` scale trap (M-SYNCPLAY-10) closed-out: carrier-pair age pins +
  docblock currency (semver PATCH — no consumer-visible shape change; doc/test
  only).** The review (`syncplay__gameux` M3) named the playback_sync echo path
  where `:8097` stamps UNIX seconds (phlix-server `SyncPlayManager.php:1506`
  `$serverTime = time();` → broadcast `:1523` — review-era cite `:1508`, 2-line
  drift @84e55800), the hub relay stamps ms (`SyncPlayRelayWorker.php:1679`
  `self::nowMs()` — review-era cite `:1603`, drift @f85f48ec) and the handler's
  own no-stamp fallback is already ms. The `39433e1` normalize (M-SYNCPLAY-04)
  already covers this decode site: at HEAD every `server_time` reaching
  `onPlaybackSync`/`onPlaybackCommand` passes `SyncPlayClient.serverTimeToMs`
  (magnitude heuristic `< 1e12 → ×1000`) and no raw-stamp consumer path remains
  (all decode sites + the ms-pinned TIME_PONG producers on both carriers —
  server `TimeSync::processPing:113` — were re-traced). Shipped here: two
  fake-clock pins locking the item's exact law — seconds-carrier and
  ms-carrier echoes of ONE instant deliver identical ms stamps and identical
  synchronized-clock age/`getAdjustedPosition` extrapolation through the SAME
  handler, and the no-stamp fallback arm stays un-scaled (small-clock vector so
  a wrongful promotion cannot pass the heuristic silently; mutation-proven:
  stripping the decode-site normalize reddens the carrier-pair pin, and 3
  sibling normalization pins move with it). Plus one stale docblock cure:
  `messages.ts` `TimeSyncState.serverTimeSec` claimed "same raw-pass law as
  `onPlaybackSync`'s serverTime" — false since `39433e1` (that stamp is now
  NORMALIZED ms, never raw); rewritten with both-sides producer cites. Rider
  for the server lane (recorded, NOT edited here): the play/pause/seek echo
  fallbacks `?? time()` (`:1076/:1128/:1175`) make the SAME `:8097` handler emit
  TWO scales for one frame type depending on whether the SENDER stamped —
  library-safe under the magnitude heuristic, exposed to non-library wire
  readers; recommended cure is `?? Messages::nowMs()` behind a SPEC producer-
  bytes re-pin. SPEC §4/§8.4 verified current against shipped behavior (no
  drift → untouched). Serial suite 7 files / 172 → 174 (+2 exact);
  typecheck/lint clean; `dist/` rebuilt deterministically (aggregate md5
  `26604ebe439fbc2764899102806c6c08` ×2).
- **`sendSeek` is now a coalescing throttle — command-repeat protection with
  a documented stance (fix lane M-SYNCPLAY-09, review `syncplay__gameux`
  M2; consumer-visible feat — semver MINOR).** A TV remote held on a seek bar
  key-repeats at 10–30 events/s and the pre-fix `sendSeek` (`client.ts:258-269`)
  was a bare synchronous dispatch: every repeat became a
  `syncplay_playback_seek` the server rebroadcasts to EVERY member
  (phlix-server `SyncPlayManager.php:1182`). The server absorbs none of it —
  its only WebSocket limiter guards the CONNECT handshake (30 conns/60 s,
  `RateLimitProfiles::WS_CONNECT`), `JoinPasswordThrottle` guards wrong group
  passwords, and `queue_limit_exceeded` (`SyncPlayManager.php:1256`) caps
  media-QUEUE depth, not command rate (all three cross-repo verified @tip).
  Shipped: leading + trailing throttle windowed by the ADDITIVE constructor
  option `seekThrottleMs` (default 250 ms; parse-at-the-boundary — negative /
  non-finite values throw a descriptive `TypeError`). The first call of a
  burst dispatches SYNCHRONOUSLY (leading edge — single-press UX is
  byte-identical to the old path, so every existing consumer call pattern —
  phlix-ui `api/syncplay.ts` case 'seek', phlix-tizen store `sendSeek(0, …)`,
  the pinned-`#v0.1.5` bundles — keeps working unchanged); repeats inside the
  window merge LATEST-WINS (intermediate seek targets are meaningless) and
  exactly ONE trailing frame carrying the last target flushes at the
  boundary — a sustained hold is wire-capped at 4 frames/s. `0` is the
  documented escape hatch: pure passthrough, zero timers (this library's one
  owned-timer exception; class-header + `onDisconnect` "schedules no timers"
  claims amended to "no PERIODIC timers" accordingly). `leaveGroup()` /
  `onDisconnect()` EAGERLY cancel a not-yet-flushed trailing seek (pinned by
  pre-advance timer-count assertions so the flush-time group guard cannot
  mask a missing cancel). Stance documented: README "Command repeat policy"
  (seek = library-coalesced; play/pause = per-intent, consumer-side gating —
  latest-wins merging a state EDGE would lose legitimate pauses;
  reportPosition cadence = consumer-owned, seconds-scale, S446 judges those
  reports); SPEC §9.1 gained a pointer sentence (pacing is client behavior,
  wire shape and §9 law untouched). New suite `test/seekCoalescing.test.ts`
  14 tests; serial suite 6 files / 158 tests → 7 / 172 (+14 exact vs 158
  baseline, measured-from-red). Mutation matrix: throttle stripped → exactly
  6 named reds; `onDisconnect`-cancel stripped → 1; `leaveGroup`-cancel
  stripped → 1 (after the named test was hardened to pin EAGER disarm);
  off-mode passthrough broken → 1. Dist rebuild deterministic ×2, aggregate
  md5 25199fb928c41407b6c09bd705e39587. Lands for pinned consumers in the
  next tag wave (v0.1.6); package version untouched in this lane.
- **The S446 `nudge` soft-desync correction is now DELIVERED —
  `handlePlaybackSync` dropped it (fix lane M-SYNCPLAY-08, review
  `syncplay__gameux` M1).** The server's owner-ruled out-of-sync reaction
  ("a rate-limited NUDGE — never a seek", phlix-server `GroupState.php:39`)
  rides the SAME `syncplay_playback_sync` frame family as an additive
  object, unicast to the drifting member by
  `SyncPlayManager::sendOutOfSyncNudge()` (phlix-server
  `src/Session/SyncPlay/SyncPlayManager.php:1569-1585` @84e55800 —
  `drift_ms`, `direction`, `suggested_rate`, `tolerance_ms`,
  `cooldown_ms`). The library extracted exactly four fields
  (`member_id`, `position`, `is_playing`, `server_time`) and dropped the
  object on the floor, stranding the "nudge, never seek" policy on the
  wire's last hop: embedders could only sniff raw frames. Shipped:
  `PlaybackSyncNudge`/`PlaybackSyncNudgeDirection` types specified to
  producer bytes (docblocks cite the emitter lines and the `GroupState`
  constants it interpolates — rate step 0.1 `:167`, tolerance default
  2000 `:124`, cooldown 1000 `:145`); `onPlaybackSync` gains an ADDITIVE
  5th optional argument (BREAKING-free — 4-arg consumers stay assignable,
  pinned by a test); `normalizeNudge()` carries with the house per-field
  narrowing — an absent `nudge` key (the group echo `:1517-1524` and every
  hub-relay frame) yields `undefined`, never a fabricated object, and a
  foreign `direction` literal is dropped not passed through.
  `PlaybackSyncPayload` gains the wire-true optional `current_media_id`
  (both producers stamp it; not delivered as its own argument — read the
  cached group) and its stale hub cite (`SyncPlayRelayWorker.php:1105/
  :1603`) re-anchored to measured `:1679`. SPEC §4 amended with the
  two-carrier law (echo vs directed nudge, both-sides cites) and §8.4's
  misnomer "S446 idle-host nudge" corrected to the out-of-sync nudge,
  pinned never-stamped on the hub lane (`SyncPlayRelayWorker.php:
  1673-1680` @f85f48ec). Fixtures are producer bytes verbatim from the
  quoted emitters. New suite 7 tests, serial suite 6 files / 158 tests
  (+7 exact vs 151 baseline); carry-through stripped → exactly 3 named
  reds (mutation-proven). Dist rebuild deterministic ×2, aggregate md5
  2327ae219348d8f5964abdce4eb8d423. Additive optional surface for
  pinned-`#v0.1.5` consumers — semver MINOR at the next tag
  (v0.1.5 → v0.2.0; package version untouched in this lane, tag wave
  decides).
- **README quick-start dials now obey the §8.4 carrier law (docs-only, fix
  lane M-SYNCPLAY-07, review `syncplay__docmaint` M7 / `syncplay__writer`
  dup).** Both former examples dialed bare URLs — no credential carrier at
  all — and the direct example omitted the `:8097` port, which points at
  :443 where no WebSocket upgrade exists. Shipped: a new `## Connecting`
  section with two labeled copy-paste-plausible snippets — **Direct —
  server `:8097`** (`wss://{host}:8097/api/v1/syncplay/ws` dialed with
  `['bearer', jwt]`; one law sentence on the bearer target carrier, the
  marker-only 101 echo, and the legacy `?token=` lane's
  credentials-in-URLs caveat, new-code-prohibited per SPEC §8.4) and
  **Via hub relay — `:8804`** (`wss://{hub}:8804/syncplay/{serverId}` with
  `['bearer', relayToken]`; the relay refuses `?token=` by design) — plus
  the Usage-block dial and the reconnect-recipe dial (`new WebSocket(URL,
  ['bearer', token])`) brought to the same law. SPEC.md carried no violating
  dial and is untouched; no `src/` or `dist/` change. Verified against
  producers on disk: phlix-server `SyncPlayAuthMiddleware::resolveHandshakeToken()`
  + `WebSocketServer` handshake gate, phlix-hub `SyncPlayRelayWorker`
  carrier + `/syncplay/{server_id}` path law.
- **`group_state.queue` is now DELIVERED — `handleGroupState` was silently
  dropping the producer's queue (fix lane M-SYNCPLAY-06, review
  `syncplay__docmaint` M2).** SPEC §4 calls the nested `group` block
  "verbatim `GroupState::getState()`", and getState() always emitted
  `queue` (`:8097` `phlix-server` `GroupState.php:970`; the `:8804`
  `phlix-hub` relay synthesizes the same key,
  `SyncPlayRelayWorker.php:1401`) — yet the library rebuilt the group
  field-by-field and discarded it, so a queue UI written to SPEC §4 read
  `undefined` through `onState` while the wire carried the array. Unlike
  `syncplay_playback_queue` (documented-as-ignored at the dispatch), the
  drop was never declared anywhere. Shipped: `PlaybackQueueItem`
  re-specified to producer bytes — `media_id` + `media_info` plus
  server-only `added_at` (UNIX seconds) + `added_by` (nullable host id at
  enqueue, `GroupState::addToQueue()` :812-817); the hub relay narrows
  items to the first two (`:1713-1747`), a per-carrier divergence now
  pinned in SPEC §4 (both the `group_state` and `playback_queue` blocks)
  and in the type docblock — absent on that carrier, never zeroed;
  `SyncPlayGroup` gains `queue?: PlaybackQueueItem[]` (wire inherits via
  `SyncPlayGroupWire`); `handleGroupState` carries it through
  `normalizeQueue` (house per-field narrowing à la `normalizeMembers`;
  a queue-less frame yields `undefined`, never a fabricated `[]`;
  a non-array garbage value degrades to `undefined`, never a throw).
  New `test/groupStateQueue.test.ts`: the primary vector is the VERBATIM
  phlix-contracts capture `syncplay-envelope-vectors.json` rail
  `groupState.state` (four-field item with real producer bytes) plus a
  hub-relay vector mirrored from `canonicalGroupPayload()`/the queue
  parser; 4 of the 6 tests are RED on the parent with the carry-through
  stripped. README quick-start's `onState` line cured. BREAKING? No —
  additive optional field + type widening; the old `PlaybackQueueItem`
  remains structurally compatible. Minor bump at the next tag wave.
  Full serial suite 5 files / 151 tests (+6 exact); typecheck/lint clean;
  dist re-built deterministically (x2, aggregate md5 in the commit body).
- **`group_list` reply rows are now the LIVE PRODUCER shape — `id`, `name`,
  `member_count`, `has_password`, `current_media`, `is_playing` inside the
  `{groups, count}` envelope (fix lane M-SYNCPLAY-05, review
  `syncplay__docmaint` M1).** SPEC §4 documented the client→server request
  and the MED-2 visibility ruling but NEVER the reply row; into that hole the
  library, README and test fixtures all poured the same invented
  `{group_id, group_name, has_password?}` row — which exists on no socket:
  `:8097` `phlix-server` `SyncPlayManager.php` `groupSummary()` :1740-1750
  (reply send :1686-1689) and `:8804` `phlix-hub` `SyncPlayRelayWorker.php`
  `handleCanonicalGroupList()` row :1938-1943 (send :1947-1950) both emit the
  six keys, always. A consumer following the old docs against a live reply
  read `groups[0].group_id` → the library's defensive `''` — the fabricated-
  field-hidden-by-fixture class, this time mirrored only against itself.
  Shipped: SPEC §4 gains a reply block pinning the six keys + `count` with
  producer coords; `GroupListResponsePayload` re-specified truthfully and
  `GroupListSummaryRow` exported; `handleGroupList` maps the real keys with
  total per-field coercion (`current_media` keeps the producer's null
  sentinel, `GroupState.php:565` `?string`); README quick-start line cured;
  test fixtures re-vendored from the quoted producer bytes (provenance header
  in-file) and the two invented-shape coercion tests converted — RED on
  parent (3), green at head. BREAKING signature: `onGroupList` now receives
  `GroupListSummaryRow[]` and `GroupListResponsePayload.groups` re-types —
  estate-wide grep of ui/mobile/server/tizen/windows `src` shows ZERO call
  sites of the WS callback or these types (their `listGroups` hits are the
  separate REST surface, already `id`/`name`-true). Consumers pin remote tags
  (`#v0.1.5`); cascade rides the next tag wave. Full serial suite 4 files /
  145 tests (delta 0 — in-place conversion, fixtures re-vendored not
  counted); typecheck/lint clean; dist re-built deterministically.
- **`playback_sync` (and the play/pause/seek echo) `server_time` — the
  consumer contract is now milliseconds on BOTH carriers (fix lane
  M-SYNCPLAY-04, review `syncplay__crossfe` M4).** The library delivered the
  raw wire stamp, but the two carriers disagree on units: the hub relay
  stamps ms (`phlix-hub` `SyncPlayRelayWorker.php:1105`/`:1603` `nowMs()`),
  while `:8097` stamps UNIX **seconds** (`phlix-server`
  `SyncPlayManager.php:1506` `time()` group echo → broadcast `:1523`, S446
  nudge `:1575`, and the play/pause/seek echo fallback `?? time()` at
  `:1076`/`:1128`/`:1175`). All-ms consumers (`TimeSync.getAdjustedPosition`,
  SPEC §4) fed seconds-scale stamps computed an elapsed of ≈ +56 years of ms
  — the playhead teleported; the burn was already confessed in the wild
  (`phlix-ui` `src/api/syncplay.ts` discarded the callback value with
  `void serverTime;`). Shipped: `SyncPlayClient.serverTimeToMs()`, a public
  static epoch-magnitude normalization (raw < 1e12 → ×1000; epoch-ms crossed
  1e12 on 2001-09-09, epoch-seconds cannot reach it before 33658) applied at
  the three decode sites (`handlePlaybackSync`/`handlePlayback`/`handleSeek`);
  the local-clock FALLBACK (frame missing `server_time`) is already ms and is
  deliberately NOT scaled. Not a signature break — the callback types and
  documented unit law were always ms; this aligns the runtime with them. The
  three stale pass-through pins were re-pinned to wire-truth carrier vectors
  (file:line provenance comments), a six-case normalization suite added
  (pure vectors, both carriers, un-scaled fallback, and an end-to-end
  no-teleport pin through `getAdjustedPosition`); full serial suite 4 files /
  145 tests. SPEC §4/§8.4 prose cured: §8.4's admitted per-carrier split now
  records that the library papers over it at the decode boundary. Same-trap
  family items M-SYNCPLAY-10/14 are cured by this fix and the §4-vs-§8.4 doc
  contradiction (M-SYNCPLAY-15) by the SPEC cure; the nudge-payload sibling
  M-SYNCPLAY-08 is a separate server-side defect, untouched here. Cascade
  deferred per the v0.1.6 wave precedent: consumers
  pin `github:#v0.1.5`, and the estate sweep found no live consumer of the
  delivered value (`phlix-tizen-client` `useSyncPlayStore.ts:615` takes arity
  3; `phlix-ui` discards it — its workaround can retire in the re-tag wave).
- **`TimeSyncPayload` — the TIME_SYNC model now matches the REAL server wire
  (fix lane M-SYNCPLAY-03, review `syncplay__crossfe`).** The interface was
  FABRICATED: it promised `{ server_time (ms), client_time (ms) }` while the
  live emit site (`phlix-server` `SyncPlayManager::handleTimeSync()`,
  `src/Session/SyncPlay/SyncPlayManager.php:1653-1659`) sends seven fields —
  `member_id`, `group_id`, `server_time` (UNIX **seconds**, `time()` — the
  `:8097` legacy quirk), `offset_ms`, `latency_ms`, `drift_rate` (float
  ≈1.0), `is_stable` — and has NEVER carried `client_time` (that name belongs
  to ping/pong only). Consumer bug path: `handleTimeSync()` read the missing
  `client_time` straight off the frame and defaulted it to `0`, handing every
  `onTimeSync` consumer a timestamp that never existed on any socket, while
  the seconds-scale `server_time` was documented as ms. Shipped: wire-truth
  `TimeSyncPayload` (byte-for-byte snake_case per the file's own mirror law),
  a new normalized `TimeSyncState` domain model with units named into the
  fields (`serverTimeSec` vs `offsetMs`), and parse-at-the-boundary handling —
  a frame that misses the server shape is DROPPED (the `handleGroupList`
  precedent) instead of half-defaulted. `onTimeSync`'s callback signature
  changes from `(serverTime, clientTime)` to `(state)`. SPEC.md §3's stale
  one-line stub ("full sync-state broadcast") is cured to the audited field
  list + unicast-reply semantics (the wire authority is the server; the stub
  predated the audit). Tests: the two fiction-pinning `handleTimeSync` cases
  flipped to server-wire truth (fixture provenance file:line-labeled), a
  regression pin proves the historic fabricated shape is now dropped, and
  `messages.test.ts` gains a compile+runtime wire-shape pin. BREAKING for any
  `onTimeSync` consumer — none exists in the estate today (grep zero hits).
- **`SyncPlayClient.handleTimePong()` — SPEC §10.1.3 now enforced on the LIVE
  pong shape; a late pong from a torn-down connection can no longer seed a
  time-sync sample (fix lane M-SYNCPLAY-02, review `syncplay__crossfe` M2).**
  The drop-on-reset rule was only ever half-live: the client's stale-pong
  defence hinged on `lastPingSendTime === null`, but that fires only for pongs
  OMITTING `client_time` — and the live server always echoes the field verbatim
  (`phlix-server` `Messages::timePong()`, round-tripping whatever
  `processPing()` captured; SPEC §10.1.2 blesses the echo as authoritative).
  A still-buffered live-shape pong surfacing after `onDisconnect()` (which
  nulls the recorded send time) therefore still seeded: the quad spanned two
  connections, and on a fast reconnect the bogus RTT could clear the
  1000 ms cap and pollute the offset — the same corruption family as the
  estate's mobile 2×-undercorrect class, measured here not guessed. Shipped:
  an outstanding ping is now required (`lastPingSendTime === null` → refuse,
  encoding §10.1.3's dropped-send-time clause literally and narrowing the
  fallback type), and an echoed `client_time` that does not equal the current
  outstanding send time is refused outright (the server echo makes mismatch
  conclusive at integer-ms granularity); a refused straggler leaves the
  outstanding ping untouched, so the real pong still lands. Regression
  vectors: live-shape pong after disconnect, and a straggler racing a fresh
  ping on the successor connection (reject-then-accept sequence). Mutation
  receipts: full guard revert reddens exactly the two new tests with zero old
  tests failing (the hole had no prior coverage); stripping the echo guard
  reddens only the straggler vector; stripping only the null check typebreaks
  `tsc` (TS2345) — it is load-bearing for the narrowing and the explicit
  fail-fast, its runtime role on the live shape shared with the echo guard.
- **`TimeSync.getOffset()` — the weighted mean no longer crushes realistic
  offsets toward zero (fix lane C09, review `syncplay__gameux` C1).** The
  divisor was `max(1, weightSum)`: with every accepted weight
  `1 / max(1, rtt)` strictly below 1 at realistic RTTs (≥ 20 ms), the window's
  `weightSum` fell below 1, froze the divisor at 1, and returned the raw
  weighted SUM — a true 120 ms offset read back as 3 ms, and `isStable()`/
  `onSync` certified the lie (the library's headline cross-device clock
  alignment was mathematically inert). Cured to SPEC §5's actual weighted mean
  `sum(w * offset) / sum(w)`, guarded only against `weightSum === 0`
  (unreachable: accepted samples carry weight ≥ 1/1000), `Math.round` for
  symmetric whole-ms output (matches the estate's shipped mobile fix
  `phlix-mobile-client` `SyncPlayService.ts`; `trunc` would retain a
  toward-zero bias on negative offsets — SPEC silent on the integer rule,
  disclosed). Honest doc divergence: the server's `TimeSync.php::getTimeOffset()`
  still carries the crush; safe because the aggregation is per-side local math
  and never on the wire (ping/pong carry raw t1/t2 only) — server lockstep fix
  reported to the orchestrator. SPEC §5 gains the explicit divisor law.
  Regression vectors: TV/phone RTT windows (20–100 ms) must land on the 120 ms
  ground truth (pre-fix measured 14), ±2 ms jitter tolerance (pre-fix |Δ|=108),
  low-RTT outlier genuinely dominating a high-RTT consensus (186; pre-fix 111,
  unweighted 134), negative-offset symmetry (−250; pre-fix −31), and the stale
  test header claiming parity with mobile's already-fixed copy is retired.
- **SPEC.md §8.4 — hub carrier cite re-anchored (docs-only micro-nit from the
  dialect-bundle review).** The `:8804` row's first carrier coordinate moved:
  `phlix-hub/src/SyncPlay/SyncPlayRelayWorker.php:47-49` → `:52-55`. The
  carrier law the cite names — "The relay token travels in the upgrade
  request's `Authorization: Bearer` header or its
  `Sec-WebSocket-Protocol: bearer, <token>` subprotocol … NEVER accepted from
  the query string" — now sits at 52-55 (token-verified against the hub tip
  `cc1e128`; the preceding `:47-49` window holds the generic connection
  paragraph). Sibling cites on the same row re-verified current: `:443-446`
  (the `extractClientToken` gate) and `:527-560` (the marker-only 101 echo).
  The inbound-dialect-guard hub lane deliberately line-neutralised its
  class-docblock prose so all three coordinates resolve identically at that
  lane's pushed tip.
- **SPEC.md §3 + §8.4 — the hub relay `:8804` now serves the canonical
  catalog (owner decision #14; docs-only, no library change).** phlix-hub
  `cc1e128` taught `SyncPlayRelayWorker` the `syncplay_*` vocabulary with a
  per-connection dialect latch (first `syncplay_*` frame picks the dialect;
  replies answer in kind; the `syncplay_`-prefixed floor is CLOSED with
  `UNKNOWN_MESSAGE` like `:8097`, while the legacy bare room vocabulary keeps
  its open verbatim floor and has zero live consumers). §8.4 gains the
  dialect law, the `pending_command` orthogonality (a client may run two
  `:8804` sockets per server+owner; `deliverToUser` fans to all), the
  documented hub deviations (hub-issued socket ids as `your_id`/`member_id`,
  shadow rooms scoped per (server, owner) — cross-user relay parties
  impossible by construction, first-member-is-host + join-order election,
  `syncplay_playback_sync` `server_time` in ms on the hub vs the `:8097`
  seconds quirk, `syncplay_time_sync` refused `hub.protocol_unsupported`,
  `password_hash` accepted-and-ignored, S446 nudge not relayed) and the
  mobile-first consumer note (phlix-mobile-client `13715d0` lifted its
  interim `RELAY_NOT_SUPPORTED` refusal in the same decision). §3 gains a
  one-line surface-applicability pointer to §8.4. Hub carrier coordinates on
  the `:8804` row re-anchored for `cc1e128` line shift (`:339-341`→
  `:443-446`, `:441-470`→`:527-560`), token-verified against the hub tip.
- **SPEC.md §8.4 fleet-status refresh (docs-only, no behavior change).** The
  fleet table was tip-stale at authoring (review footnote on the carrier-flip
  pass); every row re-verified against current `origin/master` tips:
  phlix-ui `c0b6af04`→`324b4122` (tip regenerates `dist/` post the
  `be9a5fc5`/`c0b6af04` flips; publishing re-tag still pending, owner-gated),
  phlix-tizen-client `9a5b24b`→`348c6e7` (flip + empty-token subprotocol bail
  at `6707ed3`; tip commit only refreshes committed `package/` output),
  phlix-console-client `04a1590`→`2f0ecf5` (tip adds the `WebSocketDialer`
  `wss://` TLS-dial fix; bearer seam since `04a1590`). phlix-mobile-client
  `bdbe1e1`, phlix-roku-client `07eef68`, phlix-windows-client `c75fdf0`
  unchanged (still the tips). Transitional note sharpened on disk evidence:
  the LAST estate `?token=` producers are the vendored pre-flip
  `@phlix/ui#v0.99.7` SyncPlay widget chunks — windows AND tizen both pin
  `#v0.99.7`, whose dist carries `?token=` with zero bearer offers (verified
  in each repo's installed bundle) — closing when the ui re-tag + consumer pin
  cascade lands (owner-gated). No coordinate re-anchors: all server/hub cites
  re-verified ±3 tokens against phlix-server `c11bd4ac`
  (`SyncPlayAuthMiddleware.php:471-489`, `:87`; `WebSocketServer.php:522-526`,
  `:528-543`, `:554`, `:575-582`) and phlix-hub `8a5dc12`
  (`SyncPlayRelayWorker.php:47-49`, `:339-341`, `:441-470`) — none moved.
- **SPEC.md §8.4 `:8097` carrier flip (docs-only, no behavior change).** The
  `:8097` row moves from CURRENT `?token=` / TARGET bearer to the transitional
  DUAL carrier phlix-server `424c14d0` shipped: two-entry
  `Sec-WebSocket-Protocol: bearer, <jwt>` preferred, legacy `?token=` demoted
  to RETIRING (accepted only while older builds upgrade; removal is an owner
  timing call). Carrier MISMATCH now rejects pre-101 and the 101 echoes the
  `bearer` marker only (gated on the offer). All `:8097` cites re-pinned to
  `424c14d0` — law SSOT `SyncPlayAuthMiddleware::resolveHandshakeToken()`
  (`src/Server/WebSocket/SyncPlayAuthMiddleware.php:471-489`), handshake gate
  + mismatch reject (`src/Server/WebSocket/WebSocketServer.php:522-526`,
  `:528-543`), echo (`:554`, `:575-582`, const `:87` of the middleware) — with
  phlix-server `docs/dev/WEBSOCKET_AUTH_CARRIERS.md` named as the law doc. The
  hub `:8804` bearer-only row is unchanged (cites re-verified against
  phlix-hub `8a5dc12`). Added a dated fleet-status note: ui `c0b6af04`,
  tizen `9a5b24b`, mobile `bdbe1e1`, roku `07eef68`, console `04a1590` flipped
  at tip; windows `c75fdf0` still rides `?token=` via the vendored pre-flip
  `@phlix/ui#v0.99.7` bundle.
- **SPEC.md annotation lane (docs-only, no behavior change).** Three
  wire-truth amendments pinned against the live server/hub implementations:
  §4 documents the DEPRECATED second accepted input on group create/join —
  the legacy plaintext `password` arm the server hashes server-side
  (`SyncPlayManager::groupPasswordGate`), with the clients-MUST-NOT-send rule
  and the REST-boundary reason it survives; new §8.4 codifies the WebSocket
  credential-carrier law per endpoint (`:8097` CURRENT `?token=` query with
  pre-101 rejection, TARGET `Sec-WebSocket-Protocol: bearer, <token>` as
  tracked estate debt; hub `:8804` bearer-subprotocol ONLY, query refused —
  S237); §2 gains the units footnote pinning the one hub-relay exception —
  `:8804` stamps milliseconds except `pending_command.issued_at`, which is
  UNIX SECONDS by deliberate design.

## [0.1.5] - 2026-09-14

- Release @phlix/syncplay v0.1.5 — version bump + rebuilt committed artifacts

## [0.1.4] - 2026-09-01

The wire-truth release (lane s279b, S416). Ships the previously-unreleased
S294 + S298 work together with the members-dict normalization fix below.
**Consumers currently pin v0.1.2 and are NOT bumped by this tag** — the
re-pin is deliberately its own wave (S418) because the v0.1.2→v0.1.4 delta
carries behavior, not just types.

### Fixed

- **`handleGroupState` no longer drops the server's members DICT to `[]`
  (S416).** The live wire carries `group.members` as a DICTIONARY keyed by
  member id — the shape `GroupState::getState()` has emitted since the
  initial SyncPlay commit (V1; measured, not assumed) — but the decoder's
  only branch read `Array.isArray(group.members) ? … : []`, so EVERY
  consumer going through the library silently saw ZERO members on every
  `syncplay_group_state` frame. `SyncPlayClient` now folds the dict
  (`Object.entries`, the entry KEY authoritative for `id`) into the library's
  array model behind decode; the array spelling stays accepted (it is the
  library's own output shape — re-fed frames keep working); genuinely
  non-collection values still fall back to `[]`. New test file
  `test/s416DictMembers.test.ts` pins both spellings — the dict vector is the
  REAL captured envelope (provenance: server `01340633`, dumped by
  phlix-contracts' `scripts/dump-server-syncplay-vectors.php`) and was
  mutation-verified RED against the pre-fix client before shipping GREEN.
  New exported wire type + input-side payload type (`GroupStatePayload.group`
  now types the frame AS RECEIVED; the normalized members-array output model
  is unchanged, so no consumer code moves on re-pin beyond the fix itself).
  SPEC §4's self-inconsistent example (claimed "verbatim getState()" while
  showing an array) is corrected to the dict — the "identity is `group_id`,
  NOT `id`" point it was made to illustrate stays.
- **The host now consumes its own echoed `playback_sync`, so a one-member room
  re-anchors (S294).** `handlePlaybackSync()` previously dropped every frame whose
  `member_id` was its own id — but the server broadcasts `playback_sync` to ALL
  members stamped with the HOST id (it excludes nobody, unlike play/pause/seek),
  so the host's own authoritative frame came back and was discarded and nobody
  re-anchored. Frame-type decision: a self `playback_sync` is a server-echoed
  STATE REPORT, now CONSUMED (the host re-anchor source); COMMAND frames from
  self are STILL dropped (guard remains in `handlePlayback`/`handleSeek`). Proven
  over the real wire path (encodeMessage + serializeMessage + handleIncoming)
  plus the server E2E suite; positions stay ms (SPEC §4), receive path untouched.

### Added

- **The phantom "custom transport hook" is now real: `onUnknownFrame` (S298).**
  `SyncPlayClient` previously dropped every frame whose `type` was outside the
  19 canonical `syncplay_*` types in the `default:` arm, while a comment promised
  an extension point that did not exist. Frames from non-SyncPlay vocabulary —
  e.g. the hub relay's `pending_command` push — now reach the consumer via
  `SyncPlayClientOptions.onUnknownFrame` untouched and unvalidated (new exported
  `UnknownFrame` type; `type` is a plain string so consumers compare it against
  their own vocabulary without a cast). The two canonical types the library does
  not orchestrate (`syncplay_chat`, `syncplay_playback_queue`) stay silently
  ignored, and undecodable input is still ignored — the library remains
  protocol-pure; consumers route the hub vocabulary themselves.

## [0.1.3] - 2026-08-07

### ⚠ Read first — the `v0.1.2` tag sits on a **disjoint** history

This repository contains **two root commits** — `702ef1e` and `576d22d`, both
titled "feat: @phlix/syncplay v0.1.0" and both dated the same day. The history
the `v0.1.2` tag points at was at some point replaced wholesale by an equivalent
history carrying different SHAs, and the tag was never moved.
`git merge-base v0.1.2 HEAD` returns **nothing**: the tag and `master` share no
common ancestor at all.

What that means for anyone auditing this release:

- `git log v0.1.2..HEAD` reports ~22 commits. That is **not** the release delta
  — it is the whole replacement history being re-listed because git can find no
  merge base. Do not quote that number as "commits in 0.1.3".
- A GitHub three-dot compare (`v0.1.2...v0.1.3`) is fabricated for the same
  reason and will show far more than actually changed.
- The only meaningful comparison is the **tree** diff:

  ```bash
  git diff v0.1.2 HEAD -- src     # published API + behaviour
  git diff v0.1.2 HEAD -- test .github vite.config.ts
  ```

  Every claim in this entry was derived that way, not from the commit log.

`v0.1.3` is tagged from `master`, so ancestry-based comparisons work normally
from this release onward.

### Added

- **MIT `LICENSE` file.** `package.json` has declared `"license": "MIT"` since
  `0.1.0`, but the repository shipped no license text — so the published tarball
  and the GitHub repo asserted a license they did not include. The MIT text
  (© 2026 Phlix contributors) is now present at the repo root. This matches the
  Phlix licensing split: the apps are MPL-2.0, but interop/protocol packages and
  clients — which this is — are MIT so third parties can implement the SyncPlay
  wire protocol freely. No code change; a packaging correctness fix.

- **Coverage is actually generated and uploaded in CI.** `vite.config.ts` had a
  `coverage` block, but the CI job ran plain `npm run test:run`, so no report was
  ever produced. CI now runs `npm run test:run -- --coverage`, the `lcov`
  reporter was added (it is the only one that writes `./coverage/lcov.info`), and
  a `codacy/codacy-coverage-reporter-action` step uploads that file. Two things a
  reader should know about this step: it is pinned to `@v1.0.0` rather than the
  floating `@v1`, and it carries `continue-on-error: true` so a missing token or
  a Codacy outage can never turn the build red — which also means a **failed**
  upload reports as "success". To confirm an upload really happened, read the
  step log for `Coverage data uploaded`, not the step conclusion. *(No coverage
  percentage is quoted here deliberately — none was measured for this release.)*

- **The CI workflow now runs on its own.** `syncplay-ci` was `workflow_dispatch`
  only, with the `push` / `pull_request` triggers commented out, so no push or PR
  had ever been gated by it. Both triggers are enabled on `master`, making
  lint → typecheck → build → test a real check rather than a manual one.

### Changed

- **Test suite roughly doubled: 66 → 117 cases** across the same three files —
  `test/client.test.ts` grew by 929 lines (19 → 68 cases) and
  `test/time-sync.test.ts` by 76 lines (32 → 34); `test/messages.test.ts` is
  unchanged at 15. The new `client.test.ts` cases exercise the previously untested
  inbound handlers and their guard clauses: `group_state` with a missing/`null`
  group, `group_state` with the optional fields absent, the `buffering` state and
  `group_id`/`group_name` preservation, echo-suppression on the client's own
  playback/seek frames, unknown-type frames being ignored without disturbing a
  subsequent valid one, and the host-transfer / typing / playback-sync /
  time-sync / group-list callbacks added in `0.1.2`. Nothing in `src/` was
  changed to make these pass. *(One of the two commits involved is titled
  `提升测试覆盖率` — "improve test coverage"; besides the tests it also
  regenerated `dist/`, which is how the type-level edits below reached the
  published `.d.ts` files.)*

- **Removed the redundant `?? 0` / `?? 'stopped'` fallbacks in
  `handleGroupState`** (a Codacy finding). `playback_position` and
  `playback_state` are now read straight off the incoming group object:

  ```ts
  playback_position: group.playback_position,   // was: ?? 0
  playback_state:    group.playback_state,      // was: ?? 'stopped'
  ```

  This was checked against the server rather than accepted on the strength of the
  TypeScript types, because the value being mapped comes from
  `msg as Partial<GroupStatePayload>` — an unvalidated wire object, where a
  "required" property is an assertion, not a guarantee. All five production
  emitters of `syncplay_group_state` in `phlix-server`
  (`SyncPlayManager` lines 371, 452, 972, 1126, 1161) serialise
  `GroupState::getState()`, which writes both keys unconditionally from
  non-nullable typed properties (`private int $playbackPosition = 0`,
  `private string $playbackState = self::STATE_STOPPED`). Neither
  `Connection::sendFlat()` nor `broadcastToGroup()` filters keys — both are a
  plain `array_merge` followed by a flag-less `json_encode` — and both snapshot
  restore paths (`GroupState::deserialize()` and
  `SyncPlaySnapshotService::getRawSnapshot()`) coerce to `0` / `'stopped'` rather
  than omitting. The one server helper that *can* omit these fields,
  `Messages::groupState()`, has **no production callers** (only three test files)
  and emits a flat frame with no `group` key at all, so it can never reach this
  code path — the handler returns early on `typeof group !== 'object'`. The two
  fields therefore cannot be absent or `null` on the wire, and the fallbacks were
  genuinely dead. The sibling `?? null` on `host_id`, `current_media_id` and
  `current_media_duration` was correctly **kept**: those are nullable in
  `SyncPlayGroup`, so the coalesce there normalises a possible `undefined` into
  the declared `null`, which is a real conversion rather than dead defence.
  **No observable behaviour change against any Phlix server.**

- **Type-only tidy-ups — these are NOT API changes.** They alter the emitted
  `.d.ts` text, so a reader diffing `dist/*.d.ts` between `0.1.2` and `0.1.3`
  will see churn that does not correspond to any contract movement:
  - Callback parameters in `SyncPlayClientOptions` were renamed with a leading
    underscore (`onState?: (_group: SyncPlayGroup, yourId: …)`) to satisfy an
    unused-parameter rule. These are names in a **type position** only — they are
    documentation, not bindings. No call site, argument order, or argument type
    changed, and callers never referenced them. (The renaming is partial: some
    parameters, e.g. `yourId`, `isTyping`, `position`, were left unprefixed.)
  - `Array<T>` was rewritten as `T[]` in `onGroupList`, `handleGroupList`'s local
    type, and `GroupListResponsePayload.groups`. Identical types, different
    spelling.
  - `GroupListPayload` changed from `interface GroupListPayload { [key: string]:
    never }` to `export type GroupListPayload = Record<string, never>`. Same
    structural type — still "a bare request with no fields".

- **Dev-dependency lockfile bump** from the Dependabot `npm_and_yarn` security
  group: `brace-expansion` (1.1.15 → 1.1.16, and 5.0.6 → 5.0.8 under
  `@typescript-eslint/typescript-estree`), `js-yaml` (4.2.0 → 4.3.0), `nanoid`
  (3.3.15 → 3.3.16) and `postcss` (8.5.15 → 8.5.23). `package-lock.json` only —
  all transitive **dev** dependencies of the toolchain. This package still ships
  with zero runtime dependencies and none of this reaches `dist/`.

### Documentation

- `README.md` now documents the four callbacks added in `0.1.2` that had shipped
  undocumented — `onMemberTyping`, `onHostTransfer`, `onPlaybackSync`,
  `onTimeSync` — plus `onGroupList`, wired into the README's usage example with
  their real signatures. Example-only; no behaviour change.

## [0.1.2] - 2026-07-09

### Added

- **`SyncPlayClient.onDisconnect()` + `onDisconnect` callback (B4):** added a
  public `onDisconnect(): void` method that resets all transient connection
  state when the consumer's WebSocket closes or errors — it (1) calls
  `TimeSync.reset()` (clears stale offset samples + drift so a new network path
  cannot corrupt the first post-reconnect sync), (2) sets the current `group` to
  `null` (server-side membership is gone once the socket drops), and (3) clears
  the recorded `lastPingSendTime` so a late `time_pong` from the dead connection
  cannot seed a bogus sample. A new optional `onDisconnect?` option on
  `SyncPlayClientOptions` is invoked afterwards as a consumer UI hook. The
  library still owns **no socket and no timers** — reconnect/backoff is the
  consumer's transport concern. **No wire field, message-type string, or
  time-sync math changed.** Added tests asserting that after seeding samples + a
  group, `onDisconnect()` leaves `getGroup() === null`,
  `getTimeSync().getSampleCount() === 0`, `getDriftRate() === 1.0`, the callback
  fires once, and a subsequent stray pong (no `client_time`) is ignored
  (verifying `lastPingSendTime` was cleared); plus a no-group/no-callback safety
  case and the documented re-join recovery sequence.

### Changed

- **Memoize time-sync window aggregates (P3):** `TimeSync` now caches the
  computed `{offset, latency, isStable}` keyed by a monotonic "samples version"
  integer bumped in `addSample` (accept) and `reset()`. `getOffset` /
  `getLatency` / `isStable` recompute lazily on the first access after a version
  bump and return the cached value otherwise (the pure computations moved into
  private `computeOffset` / `computeLatency` / `computeIsStable`). `getStatus`
  calls all three per accepted pong, so this avoids re-slicing and re-iterating
  the recent window three times for an unchanged dataset. **Pure performance
  optimization — the returned numbers/booleans are byte-for-byte identical to
  recomputing on every call;** public signatures are unchanged. Added tests
  asserting cached values equal freshly-computed ones, that a value read before
  an `addSample` differs after it (cache invalidates), and that `reset()` does
  not leave stale aggregates.

- **Clamp `driftRate` into `[0.99, 1.01]` (B1):** `TimeSync.updateDriftRate` now
  clamps the EMA result into `[DRIFT_RATE_MIN = 0.99, DRIFT_RATE_MAX = 1.01]`
  (both newly exported constants). A noisy or forged offset sequence could
  previously drive `driftRate` far outside this range; a value `< 1.0` in
  particular would let `getAdjustedPosition` move the playhead *backwards* for a
  forward-elapsed interval. The clamp prevents that. **Client-side hardening
  only:** no wire field, message-type string, or wire-math changed — the clamp
  is applied locally to the multiplicative drift factor and cannot desync from a
  correct server. `reset()` still restores `driftRate = 1.0`. Added tests for
  the upper/lower clamp, the in-range no-op, the exported constants, and a
  regression test asserting `getAdjustedPosition` never regresses the playhead
  for forward elapsed time after a drift-suppressing offset sequence.
- **Reject non-positive-time / negative RTT samples (B3):** `TimeSync.addSample`
  now rejects any sample whose computed `rtt < 0` (in addition to the existing
  `rtt > MAX_ACCEPTABLE_RTT` rejection). A negative rtt — e.g. a pong whose
  `clientReceive < clientSend`, or a server gap `t3 - t2` larger than the
  round-trip — would yield a negative one-way latency and a corrupt offset, so
  it is now discarded (`addSample` returns `false`, no sample stored). The guard
  is strict (`< 0`), so `rtt === 0` (the same-process / test path) is still
  accepted. **Client-side hardening only:** no wire field, message-type string,
  or time-sync math changed; this only drops bad samples and cannot desync from
  a correct server. Added tests covering the negative-rtt rejection, the
  `rtt === 0` acceptance, and an explicit high-RTT (`rtt > MAX`) rejection,
  bringing `addSample` to full branch coverage.

### Documentation

- **Epoch-ms clock contract (B8 — comment/contract only, no math change):** made
  the `now()` units contract explicit across the library. `NowFn`'s JSDoc
  (`src/framing.ts`) now states `now()` MUST return **epoch milliseconds**; the
  `TimeSync` class gains a "Clock contract" note and the constructor JSDoc,
  `OffsetSample` doc, and the previously misleading `now() / 1000` comment
  (which read "Seconds, mirroring PHP microtime(true)") are corrected to clarify
  that the stored sample `timestamp` is `now() / 1000` purely to put the drift
  `timeDelta` on the server's per-second `microtime(true)` scale, and that the
  `/ 1000` is a units bridge that presumes a ms clock and must not be removed.
  `SPEC.md` §5 gains the same clock-contract note. The `/ 1000` is unchanged and
  no numeric behavior changed; added a test documenting (via a known epoch-ms
  clock) that the drift `timeDelta` is in seconds.
- **Security model (S1):** added `SPEC.md` §8 "Security model" stating that this
  library performs no auth/authz, that the WebSocket connection MUST be
  authenticated **before** any `syncplay_*` frame, and that `password_hash` is an
  unsalted, **replayable** SHA-256 group gate (not an identity). `README.md` gains
  a Security section linking to the new SPEC sections. No source behavior change.
- **Server-derived identity contract (S2):** added `SPEC.md` §9 documenting that
  `member_id` / host ids are self-asserted on the wire and that a correct server
  MUST derive the effective identity from the authenticated connection, authorize
  host-only actions by connection identity (not the claimed id), and set the true
  sender id on rebroadcast. Added doc-comments in `src/client.ts` above
  `createGroup` / `joinGroup` / the playback senders and at both echo-suppression
  sites (`handlePlayback` / `handleSeek`) noting the §9.1 dependency on the
  server-set sender id. Comment-only; no behavioral source change.
- **Reconnect & resume recovery (B4 / P2-as-DOC):** added `SPEC.md` §10
  documenting the WS-reconnect recovery sequence — `socket close →
  client.onDisconnect() → reconnect → joinGroup(...) → resume pingTime()` — and
  what transient state a disconnect invalidates. `README.md` gains a "Reconnect
  recovery" section with the same ordering plus a recommended **exponential
  backoff with full jitter** recipe; the usage example wires the new
  `onDisconnect` callback. The reconnect *backoff timer* is explicitly a
  consumer/transport concern (this library schedules no timers) — flagged as
  documentation-only for P2 in this repo.

## [0.1.1] - 2026-06-26

### Fixed

- **GROUP_STATE interop (critical):** `SyncPlayGroup` now uses `group_id` /
  `group_name` to match the server's `GroupState::getState()`, which emits the
  group identity under those keys (NOT `id` / `name` — those belong to the
  members). Previously `client.ts` read `group.id` / `group.name`, which are
  `undefined` against the live server, silently losing group identity and the
  display name. The `group_state` handler now reads `group.group_id` /
  `group.group_name` and also surfaces `member_count`, `current_media_duration`
  (useful for clamping positions), `created_at`, and `last_activity_at` — all
  always-emitted by `getState()`. `SPEC.md` updated to the exact emitted shape.
- **`buffering` playback state:** added `'buffering'` to the `PlaybackState`
  union to mirror `GroupState::STATE_BUFFERING = 'buffering'`, which a
  `playback_state` can legitimately carry.
- Documented that `SyncPlayGroup.has_password` is a `listGroups()`-only summary
  field and is never present on a `group_state` message.

## [0.1.0] - 2026-06-26

Initial release — the single shared, canonical SyncPlay protocol + NTP
time-sync for Phlix JS clients (mobile, windows, tizen). The PHP server is the
source of truth; this package mirrors it exactly.

### Added

- `messages.ts` — `SYNCPLAY_MESSAGE_TYPES` (all 19 underscore-prefixed type
  strings mirroring `Messages.php`), `PROTOCOL_VERSION = 1`, `ALL_MESSAGE_TYPES`,
  `isValidMessageType()`, and per-message payload interfaces with exact
  snake_case wire fields plus the `SyncPlayMember` / `SyncPlayGroup` models.
- `framing.ts` — `encodeMessage(type, payload, now)` producing the canonical
  flat RAW JSON envelope (`{ type, protocol_version, timestamp, ...payload }`),
  `decodeMessage(raw)` (tolerates and unwraps the deprecated Tizen
  `{ type, data, timestamp }` wrapper), and `serializeMessage()`. The clock is
  injected — no `Date.now()` at module scope.
- `time-sync.ts` — `TimeSync` class faithfully porting `TimeSync.php`:
  `addSample(t1,t2,t3,t4)` with RTT rejection, 1/rtt-weighted-mean `getOffset()`,
  `getLatency()`, `isStable()` (variance < 50, ≥5 samples), EMA `updateDriftRate()`
  / `getDriftRate()`, `getSynchronizedTime()`, `getAdjustedPosition()`, and
  exported constants (`OFFSET_SAMPLE_COUNT`, `MAX_ACCEPTABLE_RTT`,
  `DRIFT_CORRECTION_FACTOR`, `TIME_SYNC_PROTOCOL_VERSION`). Restores the drift
  calculation that the Windows and Mobile clients omitted.
- `client.ts` — `SyncPlayClient`, a framework-agnostic orchestrator with
  injected `send` + `now`; group create/join/leave, host-only play/pause/seek,
  `reportPosition`, `pingTime`, and `handleIncoming(raw)` routing (feeds
  time-sync on pong, applies nested `group_state`, surfaces playback commands,
  host election, member joins via INFO, and errors). No WebSocket/Date deps.
- `SPEC.md` — full wire-protocol spec (all 19 types + exact JSON shapes + NTP
  algorithm + framing rule + member-event handling) and the normalized client
  divergences, so Roku/BrightScript and the PHP server can be checked against
  one document.
- Tooling matched to `@phlix/tokens`: strict TS (no `any`), Vite lib build
  (ES + CJS), Vitest (node env, v8 coverage), flat ESLint, CI workflow.

### Normalized away

- Windows: missing message types, flat `group_state` read, absent drift, buggy
  RTT formula, non-protocol `syncplay_position_report`, fake password hash.
- Tizen: invented `syncplay_member_joined` / `syncplay_member_left`, the
  `{ type, data, timestamp }` send wrapper, fake password hash.
- Roku: `syncplay.` dot prefix and HTTP-POST (canonical is underscore
  `syncplay_` over WebSocket).
