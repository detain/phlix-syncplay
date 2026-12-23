---
description: Every source, test, and config file opens with a JSDoc copyright header
globs: ["src/**/*.ts", "test/**/*.ts", "vite.config.ts", "eslint.config.js"]
---

# Copyright headers

Every `src/*.ts`, `test/*.ts`, `vite.config.ts`, and `eslint.config.js` file
opens with a JSDoc header, above any other comment or code:

```ts
/**
 * time sync.
 *
 * @copyright 2026 Joe Huss <detain@interserver.net>
 */
```

- The first line is the file basename as lowercase words without the `.ts`
  extension (`src/time-sync.ts` → `time sync.`, `test/client.test.ts` →
  `client.test.`). A camelCase basename splits into words too
  (`test/s416DictMembers.test.ts` → `s416 dict members test.`).
- This header is separate from — and sits above — the module-level JSDoc block
  that documents the file.
- `dist/` is build output and the rule follows the build (choice recorded at
  S-sp-021, 2026-12-23): the bundle entries do NOT carry the `@copyright`
  header — `dist/phlix-syncplay.js` opens with the vite lib-build module
  banner (`// src/messages.ts`) and `dist/phlix-syncplay.umd.cjs` opens
  directly with the UMD wrapper. The declaration files (`dist/*.d.ts`) do
  carry it, because `tsc` preserves the source JSDoc block. Do not "repair"
  the bundles: run `npm run build` instead of hand-editing
  `dist/phlix-syncplay.js` or `dist/*.d.ts`.
