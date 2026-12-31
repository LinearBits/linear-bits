# Root Scripts Index (`linear-bits/scripts/`)

Operational, database, QA, asset, release, and workspace automation for `linear-bits`.

## Subdirectories

| Directory | Purpose |
| --- | --- |
| [`assets/`](assets/) | Catalog asset maintenance, image variant generation, runtime verification, and stale-object cleanup |
| [`db/`](db/) | Database schema audit, disposable-DB guards, SQLC validation, migration checksum resync, and Postgres test helpers |
| [`db-cutover/`](db-cutover/) | Database cutover rehearsal scripts and verification SQL |
| [`db-split/`](db-split/) | Per-service PostgreSQL 18 schema split cutover (`cutover.sh`), sequence watermark reset, and parity verification (`verify-parity.mjs`) |
| [`docker/`](docker/) | Docker runtime entrypoint helpers |
| [`gates/`](gates/) | Unified repository gate runner (`run.mjs`) |
| [`lib/`](lib/) | Shared Node helpers (`siblingCourses.mjs`, `siblingPins.mjs`, `private-repo.mjs`, `remote-proof.mjs`, `app-context.json`) |
| [`portable/`](portable/) | Portable release/source utilities shared with sibling repositories (`pinned-source.mjs`, `release-pins.mjs`, `sdk-build.mjs`, `catalog-inventory.mjs`) |
| [`qa/`](qa/) | Local QA, Learn Doctor, functional audit, Go test audit, test lane audit, secret-leak guard, and API supervisor |
| [`release/`](release/) | Release preflight, backend readiness, runner key generation, sibling course preparation, content gates, and runtime mirror sync |
| [`scaffold/`](scaffold/) | Code generators (`new-migration.mjs`, `new-backend-module.mjs`) |
| [`self-host/`](self-host/) | Self-host helper (`self-host.sh`) and the image-based Compose file |
| [`workspace/`](workspace/) | Multi-repo workspace manifest (`manifest.json`), sync (`sync-workspace.mjs`), and verification (`verify-workspace.mjs`) |

## Stable Root Entrypoints

Root entrypoints invoked directly by `package.json`, `Dockerfile`, CI workflows, `AGENTS.md`, or `../linear-private` remain at `scripts/*.{mjs,sh,py}`:

- **Database & migrations:** `migrate-db.sh`, `check-migrations.sh`, `pre-deploy-database-gate.sh`, `verify-pg18-snapshot.sh`, `railway-private-db-snapshot.py`
- **Build & workspace bootstrap:** `postinstall.mjs`, `build-workspaces.mjs`, `run-workspaces.mjs`, `ensure-content-sync.mjs`, `sync-installed-packs.mjs`, `add-import-extensions.mjs`
- **Assets & Memory Rooms:** `assets-publish.mjs`, `assets-pull.mjs`, `assets-serve.mjs`, `assets-evict.mjs`, `assets-static-deploy.mjs`, `sync-designed-memory-rooms.mjs`, `promote-reviewed-room-images.mjs`, `render-catalog-corrections.mjs`, `import-big-o-city-release.mjs`
- **Docs, SDK, & OSS checks:** `check-docs.mjs`, `check-linearbits-sdk-api.mjs`, `check-oss-proof.mjs`, `check-retired-hosts.mjs`, `check-stripe-webhook.mjs`, `contributor-preflight.mjs`, `prepare-source-export.mjs`, `source-export-push.mjs`, `stage-release-dependencies.mjs`, `stage-ml-context.py`
