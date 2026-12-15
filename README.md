<img align="right" src=".github/icon.svg" width="84" height="84" alt="Three isometric building blocks">

# LinearBits Enterprise Platform (`linear-bits-oss`)

[Contributing](CONTRIBUTING.md) · [Support](SUPPORT.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security](SECURITY.md)

LinearBits is a unified enterprise platform integrating **Linear Learn** (memory houses, visual rooms, recall, practice, and code as proof), **Embedded Linear ERP** (multi-tenant commerce, supply, finance, HR/people, CRM/ops, analytics, and automation), **Jobs** (résumés, AI Apply, and employer ATS sync), **Collab** (real-time boards and interview whiteboards), and the **Admin Control Plane** over one integrated PostgreSQL database and unified Go + React stack.

Created by **Ahmed Abdelmaaboud**. The application is [source available under BSL 1.1](#contributing-and-license). Check the [license map](LICENSE-MAP.md) before running a combined build.

## Start here

```bash
git clone https://github.com/LinearBits/linear-bits-oss.git
cd linear-bits-oss
make community-dev
```

With Docker Compose, Node, and Go installed, this starts a standalone development stack at http://127.0.0.1:4431 using its own PostgreSQL database and local catalog fixtures. See the [standalone setup](docs/DEVELOPMENT.md#standalone-contributor-setup) for requirements, local admin access, and ports.

The launcher downloads the course and encyclopedia repositories beside this directory. For a manual install, run `node scripts/prepare-courses.mjs` first. Keep the default `-oss` directory names when cloning sibling repositories.

For local development with the workspace installed, run

```bash
make install
make dev          # Learn at http://localhost:4321
make start        # Learn + Pad API + Hocuspocus
```

Node.js `24.19.0` and PostgreSQL 18 are required; the isolated Learn functional
audit also pins PostgreSQL 18. The full workspace uses Go, Docker, and `uv`; see
[Development](docs/DEVELOPMENT.md) for the exact setup.

## Public ecosystem

Explore the public [course catalog](https://linearbits.github.io/linear-courses-oss/), [encyclopedia](https://linearbits.github.io/linear-encyclopedia-oss/), [Big O City](https://linearbits.github.io/linear-memory-language-oss/) and [runtime demo](https://linearbits.github.io/linear-runtime-oss/). GitHub hosts the [browser downloads](https://github.com/LinearBits/linear-browser-extension-oss/releases/latest) and [mobile preview sources](https://github.com/LinearBits/linear-mobile-oss/releases/latest).

## Canonical documentation

| Document | Purpose |
| --- | --- |
| [Agent instructions](AGENTS.md) | Rules every coding agent must follow |
| [Documentation index](docs/README.md) | Authoritative docs and ownership |
| [Architecture](docs/ARCHITECTURE.md) | Repositories, services, boundaries, and data flow |
| [Development](docs/DEVELOPMENT.md) | Local installation and daily workflows |
| [Extending](docs/EXTENDING.md) | Drop-in extension guides and scaffolding CLIs |
| [Testing](docs/TESTING.md) | Focused, package, release, and live verification |
| [Build](docs/BUILD.md) | Production artifacts and generated inputs |
| [Database](docs/DATABASE.md) | PostgreSQL migrations, seeds, and restore links |
| [Deployment](docs/DEPLOYMENT.md) | Self-hosted configuration and the reference Railway setup |
| [Release checklist](docs/RELEASE_CHECKLIST.md) | Customer-readiness evidence required for a release |

## Repository map

| Path | Owner |
| --- | --- |
| `web/` | Main React/Vite application (`src/shell/` host chrome, `src/surfaces/` product verticals, `src/modules/` drop-in SDK modules) and trusted judge proxy |
| `packages/` | In-tree shared libraries (`design`, `shared`, `realtime`, `sdk`, `block-editor`, `code-puzzle`, `draft-editor`, `rooms-3d`, `typealong`, `recording-tools`, `credentials-contracts`, `arch-tools`, `anim-*`) |
| `extensions/` | Workspace extension modules (`animation-hub`, `course-workbench`, `study-journal`) built on `@linearbits/sdk` |
| `../linear-browser-extension-oss/` | Chrome MV3 browser extensions (`creators`, `job-companion`, `leetcode`) in the sibling `linear-browser-extension-oss` repository (AGPL-3.0-or-later) |
| `../linear-courses-oss/` | Course packs (`algorithms`, `data-structures`, `design`, `go`, `java`, `math`, `python`) in the sibling [`LinearBits/linear-courses`](https://github.com/LinearBits/linear-courses-oss) repository built on `@linearbits/sdk` |
| `../linear-encyclopedia-oss/` | Tech Encyclopedia (`@linearbits/encyclopedia`) in the sibling [`LinearBits/linear-encyclopedia`](https://github.com/LinearBits/linear-encyclopedia-oss) repository |
| `../linear-job-oss/` | Linear Jobs sibling repository (`github.com/LinearBits/linear-job`, `@jobs/*`, `@jobs-platform/*`), with [licensing details](https://github.com/LinearBits/linear-job-oss/blob/main/LICENSE-MAP.md), injected via `-tags jobs_embedded` (`!no_jobs`) |
| `../linear-memory-language-oss/` | The Memory Language: grammar, book, room specs, Designed-Asset catalog, authoring art, and Big O City, in the [Memory Language repository](https://github.com/LinearBits/linear-memory-language-oss). Learn's generators read it and commit their outputs here |
| `../linear-mobile-oss/` | Unified Expo client for iOS and Android (Learn + ERP), in the `linear-mobile-oss` repository inside `linearbits/` (own lockfile, outside core source export) |
| `../linear-erp-oss/` | Enterprise/ERP sibling repository (`github.com/LinearBits/linear-erp`, `@erp/*`, and ERP ML), with [licensing details](https://github.com/LinearBits/linear-erp-oss/blob/main/LICENSE-MAP.md), injected via `-tags erp_embedded` (`!no_erp`) |
| `ml/` | Unified Python workspace (`services/gateway/` FastAPI gateway over `linearml-{pad,news,resume,voice,hub}`) |
| `linear-services/hocuspocus/` | Yjs collaboration service (embedded in `linearbits-app` at `/collab`) |
| `linear-services/workers/` | Cloudflare Workers (`assets-cdn`, redirects) |
| `linear-services/lib/` | Shared Worker code: forward-fetch core and `wrangler.toml` readers |
| `linear-services/piston/` | Privileged runner contract and Linode tooling |
| `backend/` | Modular Go API (`internal/domains/*`, `shared/` incl. `shared/extkit`, `db/` canonical migrations, seeds, sqlc queries) |
| `scripts/` | Multi-repo workspace sync/verify (`scripts/workspace/`), database, asset, release, and unified single-environment Railway deploy scripts |

Standalone Learn uses local catalog fixtures and runs without ERP, Jobs, or private deployment tooling. See [Architecture](docs/ARCHITECTURE.md#product-boundary) before starting those optional workspace targets.

## Common commands

```bash
make help             # all supported commands
make dev              # Learn only
make start            # local Learn stack
make test             # Learn tests
make build            # production Learn build
make learn-doctor     # report local service and runner readiness
make learn-functional-audit # isolated PostgreSQL 18 completion audit
make db-migrate       # migrate and seed DATABASE_URL
make check            # large release gate; ask before running
make ship             # maintainers only: deploy to the reference Railway environment
```

## Contributing and license

See [Contributing](CONTRIBUTING.md) for development and review, and [Security](SECURITY.md) for private vulnerability reports. Contributions are accepted under the [Contributor Assignment Agreement](CLA.md).

The [Business Source License 1.1](LICENSE) (`BUSL-1.1`) covers the [designated application code](LICENSE-MAP.md#application-code). It permits copying, modification, redistribution and non-production use. The production grant covers personal, noncommercial study and closed, no-fee courses at nonprofit educational institutions for their students and teaching staff. For other production uses, including a competing hosted service, you need [separate permission](COMMERCIAL-LICENSE.md) unless you already hold the necessary rights.

Each covered version becomes available under [GNU AGPL version 3 only](LICENSE-AGPL) on December 15, 2030 or the fourth anniversary of its first public BSL distribution, whichever comes first. Until then the covered code is source available. [Canvas](LICENSE-CANVAS.md), separate packages, content, artwork, [marks](TRADEMARKS.md) and [third-party materials](ATTRIBUTIONS.md) have their own terms. [Earlier grants](LICENSE-MAP.md#earlier-grants) remain in effect.

The SDK and the other MIT packages keep their [package licenses](LICENSE-MAP.md#software-content-and-other-materials). See [lessons and artwork](LICENSE-CONTENT.md), [notices](NOTICE) and the [source release checklist](docs/RELEASE_CHECKLIST.md#source-releases).
