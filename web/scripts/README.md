# Web Scripts Index (`linear-bits/web/scripts/`)

Build generators, architecture gates, smoke harnesses, production server modules, and code-runner verification for `linear-bits/web`.

## Subdirectories

| Directory | Purpose |
| --- | --- |
| [`article-studio/`](article-studio/) | Article importer, checks, and cover tooling |
| [`book/`](book/) | Scene Book and Memory Room Book exporters |
| [`catalog/`](catalog/) | Problem catalog metadata and difficulty calibration scripts |
| [`data/`](data/) | Structured data inputs (company interview evidence, etc.) |
| [`gates/`](gates/) | Architecture, boundary, circular-import, file-size, orphan, dead-CSS, unused-export, styles-charter, and bundle-budget gates |
| [`generators/`](generators/) | Code, SEO, route manifest, theme, quiz, dojo, memory-room, and SQL generators |
| [`lib/`](lib/) | Shared script libraries (`fileSizeRatchet.mjs`, `layers.mjs`, `siblingSuites.mjs`, `memoryLanguage.mjs`) |
| [`licenses/`](licenses/) | Third-party license checks and exports |
| [`production-server/`](production-server/) | Production static/API/judge server helpers (`clientIp.mjs`, `config.mjs`, `judgeArtifacts.mjs`, `sandboxPolicy.mjs`, `shared.mjs`, and route security tests) |
| [`rooms-studio/`](rooms-studio/) | 3D Rooms Studio authoring and validation scripts |
| [`scaffold/`](scaffold/) | Scaffolds (`new-problem`, `new-panel`, `new-addon`, `new-article`, `new-extension`, `new-effect`) |
| [`smoke/`](smoke/) | Browser, staging, console-error, layout, and route smoke checks |
| [`static-server/`](static-server/) | Pinned `serve` package that the production image installs |

## Root Entrypoints

Root files under `web/scripts/` are referenced directly by `web/package.json`, `web/vite.config.ts`, `Dockerfile`, or the runner compatibility attestation (`runnerCompatibilityAttestation.mts`):

- **Production server & judge:** `productionServer.mjs`, `judgeServer.mjs`, `pistonJudgeCertification.mjs`, `hocuspocus-server.mjs`, `serve.static.json`
- **Runner compatibility proof:** `check-production-runner-compatibility.mts`, `runnerCompatibilityAttestation.mts`, `runnerCompatibilityCorpus.mts`, `runnerCompatibilityIncremental.mts`, `runnerCompatibilityLessons.mts`, `runnerVariantSupportGeneration.mts`, `runner-case-validation.mts`
- **Vite dev/build plugins:** `viteArticleCoverUpload.mts`, `viteCatalogProxy.mts`, `viteCodeRunnerProxy.mts`, `viteErpSuites.mts`, `viteFsDeny.mts`, `viteLocalCodeRunner.mts`, `vitePaidIncidents.mts`, `viteSoftwareLicenses.mts`
- **Case generation & helpers:** `hidden-case-generation.ts`, `private-case-families.ts`, `extract-error-maps.mjs`, `precompress-dist.mjs`, `sync-capture-extension.mjs`, `pwaNavigation.mts`, `productionPublicAssets.mts`, `webDeployment.mts`
