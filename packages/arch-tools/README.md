# @linearbits/arch-tools

Zero-dependency MIT-licensed architecture governance toolkit extracted from LinearBits:

- **Layer-order & cycle detection** (`src/lib/layerRules.mjs`, `src/gates/check-boundaries.mjs`, `src/gates/check-slice-cycles.mjs`); each app passes its own layer data, e.g. `web/scripts/lib/layers.mjs`
- **Production file-size ratchet** (`src/gates/check-file-size.mjs`); `evaluateFileSizeRatchet` also runs legacy growth-only ceiling maps (`shrinkThreshold: Infinity`, `staleAtOrBelowMax: false`, optional `staleWhenMissing: false`)
- **Sibling suite gate** (`./suite-gate`, `src/gates/suite-gate.mjs`): `runSuiteArchGate(config)` is the whole web gate of `linear-erp` and `linear-job`. Each repository's `scripts/check-arch.mjs` passes only its aliases, its own boundary rules (`checkFile`), its `fileSizeRatchet.mjs` (`FILE_SIZE_RATCHET` + `MAX_PRODUCTION_FILE_LINES`) and its frozen host-import baseline; the gate adds the import graph, zero-cycle check, size ratchet and shrink-only frozen-import ratchet (`--prune-frozen-imports` drops stale baseline entries, never adds)
- **Monorepo import-graph & package metadata checks** (`src/lib/graph.mjs`, `src/gates/monorepo.mjs`)
- **Drop-in module / plugin isolation gate** (`src/gates/check-extension-isolation.mjs`)
- **Boot import graph, styles charter, dead CSS & circular-import gates** (`src/gates/`)
- **Open-source export readiness & secret/exclusion proof** (`src/oss/check-oss-proof.mjs`)

## Verification

```bash
npm test
```
