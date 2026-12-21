# Workspace packages agent instructions

Follow the root [AGENTS.md](../AGENTS.md) and [docs/MODULES.md](../docs/MODULES.md).

## Task → check

| Package | Purpose | Focused check |
| --- | --- | --- |
| `@linearbits/sdk` (`sdk/`) | Public platform module & course-pack SDK | `npm run typecheck:sdk && npm run test:sdk && npm run check:linearbits-sdk-api` |
| `@linearbits/design` (`design/`) | Token-bound UI primitives, hooks & composites | `npm run build -w @linearbits/design && npm run test -w @linearbits/design` |
| `@linearbits/shared` (`shared/`) | Shared TS wire types, errors, storage, helpers | `npm run typecheck:shared && npm run test:shared` |
| `@linearbits/realtime` (`realtime/`) | Room client, server clock & room chat hooks | `npm run typecheck:realtime && npm run test:realtime` |
| `@linearbits/arch-tools` (`arch-tools/`) | Shared boundary/ratchet checks for host + suites | `npm test -w @linearbits/arch-tools` |
| `@linearbits/oxlint-config` (`oxlint-config/`) | Shared fast oxlint config & domain rules | `npm run test -w @linearbits/oxlint-config` |
| `@linearbits/dev-tools` (`dev-tools/`) | Tree-shaken dev/staging floating toolbar | `npm run typecheck -w @linearbits/dev-tools` |
| Any other package | See [README.md](README.md) | `npm test -w <package name>` |

## Conventions

- Keep `"sideEffects"` accurate (`false` or `["**/*.css"]`) so consumer bundles tree-shake cleanly.
- After adding or removing public modules in `packages/design/src/`, run `npm run gen:exports -w @linearbits/design`.
- Never pass `--breaking` to `npm run check:linearbits-sdk-api` without explicit user approval.
- Keep shared dependency versions aligned across all workspace manifests (`npm run check:workspace-deps`).
- Use named exports (default exports only where a framework requires them).
