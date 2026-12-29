# Web app agent instructions

Follow the root [AGENTS.md](../AGENTS.md) and [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md). This file routes `web/` work to the right checks and records non-deducible traps.

## Task → doc / skill / command

A skill marked *local* is ignored by Git, so a fresh clone does not have it. Use it when `../.agents/skills/<name>/SKILL.md` exists.

| Task | Load / read first | Focused check |
| --- | --- | --- |
| New learner page or URL-backed overlay | [docs/EXTENDING.md](../docs/EXTENDING.md), `src/lib/navigation/README.md` | `npm --prefix web run check:route-manifest` |
| API calls, TanStack Query hooks, account state | `src/platform/api/query/README.md`, `src/platform/api/queries/__templates/README.md` | `npm --prefix web run check:boundaries` |
| Design tokens, typography, CSS, primitives | `DESIGN.md`, `../packages/design/README.md`, `vercel-composition-patterns` skill (local) | `npm --prefix web run check:design` |
| React components & performance | `../docs/ARCHITECTURE.md#frontend-boundaries`, `vercel-react-best-practices` skill (local) | `npm --prefix web run typecheck` |
| Unit / component tests | `../docs/TESTING.md#1-focused-iteration`, `vitest` skill (local) | `npm exec --workspace web -- vitest run <file>` |
| Articles Studio / Memory Rooms | `content/articles/AGENTS.md`, `../docs/EXTENDING.md#drop-in-3d-memory-rooms` | `npm --prefix web run articles:check` |
| Telemetry / PostHog events | `../.agents/skills/telemetry-standards/SKILL.md` | `npm exec --workspace web -- vitest run src/lib/analytics/` |
| Sibling suite mount (`@erp`, `@jobs`, `@memory`) | `scripts/lib/siblingSuites.mjs`, `src/surfaces/README.md` | `node --test web/scripts/lib/siblingSuites.test.mjs` |

## Non-deducible traps

- **Layering is strictly acyclic.** `LAYER_ALLOW` in `scripts/lib/layers.mjs` drives both ESLint and `check:boundaries`. Put shared cross-slice code in `src/lib/`, `src/platform/`, or `@linearbits/design` — never add upward imports or cross-module imports under `src/modules/`.
- **Account-scoped server state.** Every TanStack Query key goes through `useAccountQuery` / account-identity prefixing in `src/platform/api/query/`; `check-server-state.mjs` fails on new module-level caches or self-guarded fetch effects.
- **One HTTP client.** Call the pad API through `platformFetchResult`/`platformFetch` in `src/platform/api/platformClient.ts` (add a `schema` for a body a screen dereferences); `check-raw-fetch.mjs` (in `check:boundaries`) fails a new raw `fetch` and only lets the baseline shrink.
- **No `@ts-nocheck` and shrinking escapes.** `check-type-escapes.mjs` (in `check:boundaries`) forbids `@ts-nocheck` across `web/src` and `packages/*/src` and freezes `eslint-disable` comments and empty `catch {}` blocks per file (`scripts/lib/typeEscapesRatchet.json`, shrink-only).
- **One ErrorBoundary primitive.** Build surface and widget error boundaries around `ErrorBoundary` from `@linearbits/design/ui/ErrorBoundary` and report caught crashes via `reportCrash` in `src/lib/telemetry/crashReporter.ts`.
- **No `components/ui` folder.** Shared primitives live in `@linearbits/design` (`packages/design/`). `check-file-size.mjs` (in `check:boundaries`) enforces the 600-LOC ceiling across both `web/src` and `packages/*/src` (shrink-only ratchet in `scripts/lib/fileSizeRatchet.mjs`).
- **Shared utilities live in `src/lib/utils/`.** Reuse `plural`/`countLabel`, `isRecord`, `clamp`, `escapeHtml`/`escapeHtmlAttribute`, `escapeRegExp`, and `shuffle` rather than defining local copies; `src/lib/utils/sharedHelpers.lint.test.ts` blocks new local declarations.
- **Browser storage goes through `safeLocal`/`safeSession`.** Import `safeLocal`/`safeSession` (or `safeLocalStorage`/`safeSessionStorage`/`eachStorageKey`) from `@/lib/persistence/safeStorage`; `src/lib/persistence/rawStorage.lint.test.ts` freezes the remaining raw sites (shrink-only).
- **Clipboard in Safari.** Pass a `Promise<string>` directly to the clipboard helper instead of `await`ing before writing to `navigator.clipboard`.
- **Generated files.** Never hand-edit `src/plugins/_generated/**`, `src/content/_generated/**`, `src/lib/_generated/**`, or `public/spa-routes.json`. Run the owning `build:*` script and verify with `npm --prefix web run check:generated`.
- **Runner compat attestation.** Run `npm --prefix web run check:runner-compat-attestation -- --explain` before ever running `--write-attestation`.
