# @linearbits/arch-tools

Zero-dependency architecture checks that LinearBits and its sibling repositories run in CI.

[What it checks](#what-it-checks) · [Example](#example) · [Import paths](#import-paths) ·
[Verification](#verification)

Each check is a function that takes your configuration. The rules themselves, such as which layer may
import which, stay in the repository that uses the check.

## What it checks

- **Layer-order & cycle detection** (`src/lib/layerRules.mjs`, `src/gates/check-boundaries.mjs`, `src/gates/check-slice-cycles.mjs`); each app passes its own layer data, e.g. `web/scripts/lib/layers.mjs`
- **Production file-size ratchet** (`src/gates/check-file-size.mjs`); `evaluateFileSizeRatchet` also runs legacy growth-only ceiling maps (`shrinkThreshold: Infinity`, `staleAtOrBelowMax: false`, optional `staleWhenMissing: false`)
- **Sibling suite gate** (`./suite-gate`, `src/gates/suite-gate.mjs`): `runSuiteArchGate(config)` is the whole web gate of `linear-erp` and `linear-job`. Each repository's `scripts/check-arch.mjs` passes only its aliases, its own boundary rules (`checkFile`), its `fileSizeRatchet.mjs` (`FILE_SIZE_RATCHET` + `MAX_PRODUCTION_FILE_LINES`) and its frozen host-import baseline; the gate adds the import graph, zero-cycle check, size ratchet and shrink-only frozen-import ratchet (`--prune-frozen-imports` drops stale baseline entries, never adds). An optional `smallText` baseline keeps font sizes under 12px from growing
- **Monorepo import-graph & package metadata checks** (`src/lib/graph.mjs`, `src/gates/monorepo.mjs`)
- **Drop-in module / plugin isolation gate** (`src/gates/check-extension-isolation.mjs`)
- **Boot import graph, styles charter, dead CSS & circular-import gates** (`src/gates/`)
- **Public source export readiness & secret/exclusion proof** (`src/oss/check-oss-proof.mjs`)

## Example

Test a layer map for cycles:

```js
import { forbiddenMapOf, layerCycleGroups } from '@linearbits/arch-tools/layer-rules';

const allow = { design: [], lib: ['design'], shell: ['lib', 'design'] };

layerCycleGroups(allow); // []
layerCycleGroups({ ...allow, lib: ['design', 'shell'] });
// [{ layers: ['lib', 'shell'], edges: ['lib -> shell', 'shell -> lib'] }]

forbiddenMapOf(allow).lib; // ['shell']
```

The web app's configuration is in [`web/scripts/lib/layers.mjs`](../../web/scripts/lib/layers.mjs), and its
gates are in [`web/scripts/gates/`](../../web/scripts/gates).

## Import paths

The package root exports every function. Each check also has its own path:

| Path                                               | Check                                                                   |
| -------------------------------------------------- | ----------------------------------------------------------------------- |
| `./layer-rules`, `./boundaries`, `./slice-cycles`  | Import layers and cycles between slices                                 |
| `./graph`, `./walkFiles`, `./circular`             | Import graph, file walking, and circular imports                        |
| `./file-size`                                      | Production file-size ratchet                                            |
| `./suite-gate`                                     | The whole gate for a sibling suite                                      |
| `./extension-isolation`                            | Module isolation                                                        |
| `./boot-imports`, `./styles-charter`, `./dead-css` | First-paint imports and CSS                                             |
| `./monorepo`                                       | Package metadata and host imports                                       |
| `./ratchet-rules`                                  | Lint counts that may only go down                                       |
| `./oss-proof`                                      | Required files, secrets, and excluded paths in the public source export |

`./circular` needs `madge` from the caller. The package is an npm workspace and is not published to npm.

## Verification

From the repository root:

```bash
npm test -w @linearbits/arch-tools
```

## License

[MIT](LICENSE)
