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
