# Product Surfaces (`src/surfaces/<domain>/<surface>/`)

Product verticals live by business domain under `src/surfaces/`, while `src/shell/`
holds only pure host chrome, authentication, routing, global search, config, and
workspace framing. Self-contained extension manifests live in `src/modules/<domain>/<id>/module.ts`.

## Sealed surfaces (`SEALED_APPS`)

| Surface                          | Alias    | Route    | Entry                                       |
| -------------------------------- | -------- | -------- | ------------------------------------------- |
| `platform/admin/`                | `@admin` | `/admin` | `AdminConsole.tsx`                          |
| `../../linear-job/web/apps/jobs` | `@jobs`  | `/jobs`  | `JobsApp.tsx` (sibling repo overlay)        |
| `../../linear-erp/web/apps/erp`  | `@erp`   | `/erp`   | `ErpApp.tsx` (sibling repo overlay)         |

A sealed surface may import the host app's seams (`@/lib`, `@/platform`, `@/design`,
`@/shell/<slice>`, `@/surfaces/<domain>/<slice>`). Nothing outside it may import it
except the lazy `import()` calls in its route entry under `src/shell/routing/`.

## Adding a sealed surface

1. Create `src/surfaces/<domain>/<name>/` with one entry component and its internal sub-layers. Declare its page in a `<id>.route.ts` with `router: true`, so the generated route table loads its entry with `routedApp`, which mounts the one app router (`shell/routing/AppRouter.tsx`). Imports inside a sealed surface use its own alias (`@<name>/…`); `@/…` always means the shared platform/learner tree.
2. Add the `SEALED_APPS` entry in `web/scripts/lib/layers.mjs`, the `@<name>/*` path in
   `web/tsconfig.json`, and the `'@<name>'` alias in `web/vite.config.ts` (before
   `'@'`).
3. Point `appEntryImporter` in `web/scripts/gates/check-boundaries.mjs` and `ROUTE_ENTRY_FILES` in
   `web/eslint.config.js` at the file holding the lazy edge, and follow
   [the learner-facing page checklist](../../../docs/EXTENDING.md#checklist-for-a-learner-facing-page) for the page declaration.
4. Give the surface a core module entry (`src/lib/extensions/coreModules.ts`, with its Go module in
   `backend/internal/app/core_modules.go`) so it has a switch and can be required by modules.
5. Run `npm --prefix web run check:boundaries` and
   `npm --prefix web run check:lint`.

## Mounting a sibling suite

A suite (Jobs in `../linear-job`, ERP in `../linear-erp`, Memory Language in `../linear-memory-language`)
mounts from one record in
[`web/scripts/lib/siblingSuites.mjs`](../../scripts/lib/siblingSuites.mjs): its repository, import
aliases, stub folder, modules folder, source and release-test folders, the host modules only it
imports, and the build switch that requires its source. `vite.config.ts`, `vitest.erp.config.ts`,
`vitest.jobs.config.ts`, `vitest.memory-language.config.ts`, `eslint.config.js`, `knip.js`, and the
`check-orphans`, `check-unused-exports`, and `check-dead-css` gates read that record. To mount
another suite, add its record and its stub folder (a typed twin of every file the host imports
through the alias, as `web/src/lib/erpPlatform/unavailableErp/shell/ErpShellEntry.tsx` is for `@erp`), then run `node --test
web/scripts/lib/siblingSuites.test.mjs`. It names what is still missing: the `web/tsconfig.json` path, the `@source` lines in
`web/src/styles/app-utilities.css`, the root `Dockerfile` switch and `COPY .release-deps/<repo>`
line, the `scripts/stage-release-dependencies.mjs` layouts, the release gate switch, the workspace
manifest entry, the CI checkout and pin, `web/vitest.<id>.config.ts` with its `test:<id>` script,
and the lazy route and core module of steps 3 and 4 above.
