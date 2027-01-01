# Agent contract

These instructions apply to every AI or automation agent working in this repository.

## Read before changing code

1. Read [docs/README.md](docs/README.md) and the canonical document for the task.
2. Inspect the current checkout, dirty files, sibling repository revisions, and live environment before reusing old evidence.
3. Preserve unrelated work. Do not overwrite or delete files you do not own.

## Verification

- During iteration, run the smallest focused test that proves the changed behavior.
- Run a large sweep only when it materially verifies current work; record its scope and result. Keep iteration focused.
- Before `--write-attestation`, run `npm --prefix web run check:runner-compat-attestation -- --explain`. If every changed path is `skip`, do not regenerate. If any path is `must`, ask the user. Never patch `inputDigest` by hand.
- Do not rerun a large suite for an unchanged commit when current evidence already exists. Record the tested commit and reuse that evidence.
- A unit suite is not a release. Customer readiness also requires build, migration/seed, deployed health, public smoke, browser flow, and authenticated persistence evidence where applicable.
- Use the existing Google release-test account designated by the maintainer. Never create a replacement, expose its cookie or credentials, or use it for destructive, billing, checkout, or payment actions. A harmless learning-progress write is allowed only when the user authorizes release validation.
- **Local ERP owner workspace testing**: Whenever testing ERP locally as the platform owner or delegated `erp-platform` admins, ALWAYS use the seeded private-repo `LINEARBITS` owner workspace (`3fe04af4-c111-55e1-950d-90b8d9fd3534`) with its default production owner companies — **Noor Shop** (`NOOR-SHOP`), **Totsy Joy** (`TOTSY-JOY`), and **LinearBits Platform** (`LB-PLATFORM`). Local launchers (`make start`, `make backend`, `make community-dev`) and `make seed-owner-erp` (`scripts/seed-owner-erp.sh`) ingest this bundle automatically from `../linear-private/linear-erp/backend/db/seed/data/tenants/LINEARBITS` into loopback PostgreSQL. Never substitute synthetic empty workspaces when validating owner/admin ERP flows locally.

## Build and deploy

- Follow [docs/BUILD.md](docs/BUILD.md), [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), and [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md); do not invent alternate commands.
- Deploy to the single Railway `production` environment with `make ship-image` (the CI-built image for the commit, by digest) or `make ship-prod` (both run `../linear-private/linear-bits/scripts/ship.sh`); never deploy ad-hoc from dashboards.
- `linearbits-app` builds from the root `Dockerfile` of this repo, including `packages/anim-*`, `backend/`, `web/`, and `linear-services/hocuspocus/`. Never use Railway's dashboard redeploy for it.
- When shipping an `EmailArtVersion` bump (`backend/shared/mail/art.go` and `web/public/assets/email/<version>/`), never overwrite prior versions in place; ensure `web/public/assets/email/<version>/` deploys before or alongside the backend (bundled in `linearbits-app`, or published first when `MAIL_ASSET_BASE_URL` uses a separate host/CDN) and smoke-check `/assets/email/<version>/` returns `200` with `Cross-Origin-Resource-Policy: cross-origin` before sending campaigns.
- Never print or commit secrets, session cookies, database URLs, or sealed Railway values.

## Git and worktree hygiene

- Commit verified progress frequently after each completed milestone (rather than leaving large uncommitted diffs across sessions or phases). Keep commits scoped, never commit secrets or temp artifacts, and check `git status` before staging when unrelated edits are present.
- Always delete stale git worktrees (`git worktree remove <path>`) and prune worktree metadata (`git worktree prune`) after merging, releasing, or completing work in temporary worktrees.
- Clean up merged local topic branches once landed.

## Database

- `backend/db/` is the single canonical home for migrations (`backend/db/migrations/`), seeds (`backend/db/seeds/`), and queries (`backend/db/queries/`).
- Use `scripts/migrate-db.sh`; never apply ad-hoc production SQL as a substitute for a migration.
- Back up the target database before deploying migration changes.

## Documentation

- Durable guidance belongs in the canonical files indexed by [docs/README.md](docs/README.md).
- Do not add dated status reports, completed refactor plans, audit dumps, or duplicated architecture/deployment guides.
- Update docs, commands, tests, and links in the same change. Run `npm run check:docs` before handoff.

## Modules and Extensions

- Build self-contained platform modules under `web/src/modules/<domain>/<id>/module.ts` (`<domain>` is the manifest `category` in lower case; see [docs/MODULES.md](docs/MODULES.md#platform-module-domains)) using `@linearbits/sdk` (`defineModule`, `usePlatformHost`, `host.state`), `react`, and `lucide-react`; modules must never import sibling modules, `shell/`, or `surfaces/`. Course and content packs use the pack contract in the same SDK (`@linearbits/sdk/plugin` and `@linearbits/sdk/course-*`). See [docs/EXTENDING.md](docs/EXTENDING.md).
- Keep `npm run check:linearbits-sdk-api` green. Accept additive SDK changes with `--update`; never pass `--breaking` without the user's approval.

## Articles Studio

- For article writing, memory scenes, cover art, article assets, importer rules, or reader UI, read [web/content/articles/AUTHORING.md](web/content/articles/AUTHORING.md) and [web/content/articles/AGENTS.md](web/content/articles/AGENTS.md). The article contract extends [the Memory Room Grammar](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-room-grammar.md); do not replace real character interactions with icons or diagrams.
- The Memory Language sources (grammar, book, room specs, the Designed-Asset catalog workstation, authoring art, and Big O City) live in the sibling `../linear-memory-language` repository; read its [AGENTS.md](https://github.com/LinearBits/linear-memory-language/blob/main/AGENTS.md) before changing them. Its `web/` tree also holds the Memory Language UI (the reader, the memory rooms, the Memory House, and the admin review), mounted into Learn as the `memory-language` sibling suite (`@memory/*`, `@memory-platform/*`). Learn keeps the room kernel other features embed and the files generated from the sources.
- Memory room authoring adheres to [Memory Room Grammar v3.1 Human Inference](https://github.com/LinearBits/linear-memory-language/blob/main/docs/memory-room-grammar-v3-human-inference.md). Every room must define a first-class `causal_inference` block (Visual Paradox → Constraint Question → Invariant Rule → Code Mapping), declare its `temporal_mode` and `style_mode`, draw from the designated Palace Wing architecture, and use emotionally charged real-life physical representations rendered in the **LinearBits Handcrafted 1:12 Miniature Diorama & Tactile Stop-Motion Aesthetic** (forbidding generic "Pixar-style" CGI renders).

## Cross-repo engineering standards

Follow the canonical [LinearBits cross-repo standards](https://github.com/LinearBits/.github/blob/main/standards/INDEX.md) (local sibling path: `../.github/standards/INDEX.md`).

- Before any non-trivial change or refactor (>1 file, core/shared code, public contract, DB schema, or dependency), read `LLM-PLAYBOOK.md` and write the pre-refactor Change Contract.
- Follow the matching `languages/*.md` guide, `ARCHITECTURE-AND-EXTENSIBILITY.md`, `LOGGING-ERRORS-AND-OBSERVABILITY.md`, and `CANONICAL-LIBRARIES.md`.
- Repo-specific rules in this file narrow or override org defaults only where explicitly stated. Never add unapproved libraries, bypass extension points, or drive-by rewrite unrelated files.
